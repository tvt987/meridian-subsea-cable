namespace MeridianSubsea.Domain;

public static class OpticalLinkBudgetEngine
{
    public const double PlanckConstantJSec = 6.62607015e-34;
    public const double ReferenceFrequencyHz = 193.1e12;
    public const double ReferenceBandwidthHz = 12.5e9;
    public const double SpeedOfLightKmPerSec = 299792.458;
    public const double FiberRefractiveIndex = 1.4682;
    public const double SymbolRateGhz = 35.0;
    public const double FecOverhead = 0.15;
    public const double MaxEdfaGainDb = 22.0;
    public const double QpskThresholdGsnrDb = 8.0;
    public const double RoadmHopLatencyMs = 0.85;

    // Single-span GN-model Kerr NLI factor (mW^-2) scaled by band occupancy
    public const double NliEtaCBandPerMw2 = 1.9e-5;
    public const double NliEtaCPlusLPerMw2 = 3.2e-5;

    // Reference quantum noise power in 12.5 GHz (0.1 nm) in mW (~1.59937e-6 mW = -57.96 dBm)
    public static readonly double QuantumNoiseRefMw =
        PlanckConstantJSec * ReferenceFrequencyHz * ReferenceBandwidthHz * 1000.0;

    public static double Round(double value, int digits = 3) =>
        Math.Round(value, digits, MidpointRounding.AwayFromZero);

    public static double DbmToMw(double dbm) => Math.Pow(10.0, dbm / 10.0);

    public static double MwToDbm(double mw) => 10.0 * Math.Log10(Math.Max(mw, 1e-18));

    public static double DbToLinear(double db) => Math.Pow(10.0, db / 10.0);

    public static double LinearToDb(double linear) => 10.0 * Math.Log10(Math.Max(linear, 1e-18));

    public static double ComputeOneWayPropagationMs(double lengthKm) =>
        (lengthKm * FiberRefractiveIndex / SpeedOfLightKmPerSec) * 1000.0;

    public static double ComputeRoundTripMs(double lengthKm, int hopCount = 1) =>
        (2.0 * ComputeOneWayPropagationMs(lengthKm)) + (hopCount * RoadmHopLatencyMs);

    public static LinkBudgetResponse Compute(LinkBudgetRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        Validate(request);

        var cable = !string.IsNullOrWhiteSpace(request.CableId)
            ? SubseaCatalog.GetCable(request.CableId)
            : null;

        var cableId = cable?.Id ?? (string.IsNullOrWhiteSpace(request.CableId) ? "CUSTOM-SUBSEA" : request.CableId);
        var cableName = cable?.Name ?? "Custom DWDM Subsea Trunk";

        var lengthKm = request.CableLengthKm;
        var spacingKm = request.RepeaterSpacingKm;
        var attenuation = request.AttenuationDbPerKm;
        var noiseFigureDb = request.NoiseFigureDb;
        var launchPowerDbm = request.LaunchPowerDbm;
        var fiberPairs = request.FiberPairs;
        var bandMode = request.BandMode;
        var spliceMarginDb = request.SpliceMarginDb;
        var implPenaltyDb = request.ImplementationPenaltyDb;

        var spanCount = Math.Max(1, (int)Math.Ceiling(lengthKm / spacingKm));
        var repeaterCount = Math.Max(0, spanCount - 1);
        var effectiveSpanLengthKm = lengthKm / spanCount;
        var spanLossDb = (attenuation * effectiveSpanLengthKm) + spliceMarginDb;
        var totalFiberLossDb = (attenuation * lengthKm) + (spanCount * spliceMarginDb);

        var edfaGainDb = Math.Min(spanLossDb, MaxEdfaGainDb);
        var gainSaturated = spanLossDb > MaxEdfaGainDb;
        var netSpanDeficitDb = Math.Max(0.0, spanLossDb - MaxEdfaGainDb);

        var launchPowerMw = DbmToMw(launchPowerDbm);
        var nfLinear = DbToLinear(noiseFigureDb);
        var gainLinear = DbToLinear(edfaGainDb);

        // Single-span ASE noise power in 12.5 GHz reference bandwidth (mW)
        var asePerSpanMw = nfLinear * Math.Max(gainLinear - 1.0, 0.05) * QuantumNoiseRefMw;

        // Nonlinear Kerr NLI scales with effective length factor and band occupancy
        var alphaNpPerKm = attenuation / 4.342944819;
        var effectiveNonlinearLengthKm = (1.0 - Math.Exp(-alphaNpPerKm * effectiveSpanLengthKm)) / alphaNpPerKm;
        var referenceLeffKm = (1.0 - Math.Exp(-(0.16 / 4.342944819) * 70.0)) / (0.16 / 4.342944819);
        var etaBase = bandMode == BandMode.C_PLUS_L_BAND ? NliEtaCPlusLPerMw2 : NliEtaCBandPerMw2;
        var etaSpan = etaBase * (effectiveNonlinearLengthKm / referenceLeffKm);

        // GN-model optimal launch power (mW): P_opt = (P_ASE / (2 * eta))^(1/3)
        var optimalPowerMw = Math.Cbrt(asePerSpanMw / (2.0 * etaSpan));
        var optimalLaunchPowerDbm = MwToDbm(optimalPowerMw);

        var sawtooth = new List<RepeaterSpanPoint>(spanCount);
        var cumulativeAseMw = 0.0;
        var cumulativeNliMw = 0.0;
        var currentLaunchDbm = launchPowerDbm;

        for (var i = 1; i <= spanCount; i++)
        {
            var distStart = (i - 1) * effectiveSpanLengthKm;
            var distEnd = i * effectiveSpanLengthKm;
            var inputDbm = currentLaunchDbm - spanLossDb;
            var outputDbm = inputDbm + edfaGainDb;
            var spanSignalMw = DbmToMw(currentLaunchDbm);

            var spanNliMw = etaSpan * spanSignalMw * spanSignalMw * spanSignalMw;
            cumulativeAseMw += asePerSpanMw;
            cumulativeNliMw += spanNliMw;

            var receivedSignalMw = DbmToMw(outputDbm);
            var cumAseOsnrDb = LinearToDb(receivedSignalMw / cumulativeAseMw);
            var cumGsnrDb = LinearToDb(receivedSignalMw / (cumulativeAseMw + cumulativeNliMw));

            sawtooth.Add(new RepeaterSpanPoint(
                SpanIndex: i,
                DistanceStartKm: Round(distStart, 1),
                DistanceEndKm: Round(distEnd, 1),
                SpanLengthKm: Round(effectiveSpanLengthKm, 2),
                SpanLossDb: Round(spanLossDb, 3),
                InputPowerDbm: Round(inputDbm, 3),
                OutputPowerDbm: Round(outputDbm, 3),
                EdfaGainDb: Round(edfaGainDb, 3),
                CumulativeAseOsnrDb: Round(cumAseOsnrDb, 3),
                CumulativeGsnrDb: Round(cumGsnrDb, 3),
                GainSaturated: gainSaturated));

            currentLaunchDbm -= netSpanDeficitDb;
        }

        var terminalSignalMw = DbmToMw(sawtooth[^1].OutputPowerDbm);
        var terminalAseOsnrDb = LinearToDb(terminalSignalMw / cumulativeAseMw);
        var terminalNliSnrDb = LinearToDb(terminalSignalMw / cumulativeNliMw);
        var terminalGsnrDb = LinearToDb(terminalSignalMw / (cumulativeAseMw + cumulativeNliMw));
        var osnrMarginDb = terminalGsnrDb - QpskThresholdGsnrDb;

        // Symbol-rate adjusted effective SNR with transceiver implementation penalty
        var gsnrLinear = terminalSignalMw / (cumulativeAseMw + cumulativeNliMw);
        var penaltyLinear = DbToLinear(implPenaltyDb);
        var effectiveSymbolSnrLinear = gsnrLinear * ((ReferenceBandwidthHz / 1e9) / SymbolRateGhz) / penaltyLinear;
        var effectiveSymbolSnrDb = LinearToDb(effectiveSymbolSnrLinear);

        // Dual-polarization Shannon-Hartley spectral efficiency with SD-FEC overhead
        var spectralEfficiency = 2.0 * Math.Log2(1.0 + effectiveSymbolSnrLinear) * (1.0 - FecOverhead);
        var channelsPerFiber = bandMode == BandMode.C_PLUS_L_BAND ? 192 : 96;
        var capacityPerChannelGbps = spectralEfficiency * SymbolRateGhz;
        var capacityPerFiberPairTbps = (capacityPerChannelGbps * channelsPerFiber) / 1000.0;
        var totalCableCapacityTbps = capacityPerFiberPairTbps * fiberPairs;

        var modulationFormat = SelectModulationFormat(terminalGsnrDb);
        var healthStatus = terminalGsnrDb >= 14.0
            ? "OPTIMAL"
            : terminalGsnrDb >= 9.5
                ? "MARGINAL"
                : "CRITICAL";

        // Double-ended DC Power Feed Equipment (PFE) voltage per shore end:
        // V_end = 0.5 * (I * R_copper * L + N_rep * V_rep), I = 0.95 A, R = 0.92 Ohm/km, V_rep = 38 V
        const double trunkCurrentAmp = 0.95;
        const double conductorOhmPerKm = 0.92;
        const double repeaterVoltageDropV = 38.0;
        var totalSystemVoltageV = (trunkCurrentAmp * conductorOhmPerKm * lengthKm) + (repeaterCount * repeaterVoltageDropV);
        var pfeVoltageKv = (totalSystemVoltageV * 0.5) / 1000.0;

        var oneWayMs = ComputeOneWayPropagationMs(lengthKm);
        var rttMs = ComputeRoundTripMs(lengthKm, hopCount: 1);

        return new LinkBudgetResponse(
            CableId: cableId,
            CableName: cableName,
            CableLengthKm: Round(lengthKm, 1),
            EffectiveSpanLengthKm: Round(effectiveSpanLengthKm, 2),
            SpanCount: spanCount,
            RepeaterCount: repeaterCount,
            AttenuationDbPerKm: Round(attenuation, 4),
            NoiseFigureDb: Round(noiseFigureDb, 2),
            LaunchPowerDbm: Round(launchPowerDbm, 2),
            SpanLossDb: Round(spanLossDb, 3),
            TotalFiberLossDb: Round(totalFiberLossDb, 2),
            TerminalAseOsnrDb: Round(terminalAseOsnrDb, 3),
            TerminalNliSnrDb: Round(terminalNliSnrDb, 3),
            TerminalGsnrDb: Round(terminalGsnrDb, 3),
            EffectiveSymbolSnrDb: Round(effectiveSymbolSnrDb, 3),
            OsnrMarginOverQpskDb: Round(osnrMarginDb, 3),
            ModulationFormat: modulationFormat,
            SpectralEfficiencyBitsPerHz: Round(spectralEfficiency, 3),
            ChannelsPerFiber: channelsPerFiber,
            FiberPairs: fiberPairs,
            BandMode: bandMode,
            CapacityPerChannelGbps: Round(capacityPerChannelGbps, 2),
            CapacityPerFiberPairTbps: Round(capacityPerFiberPairTbps, 3),
            TotalCableCapacityTbps: Round(totalCableCapacityTbps, 2),
            OneWayLatencyMs: Round(oneWayMs, 3),
            RoundTripLatencyMs: Round(rttMs, 3),
            PowerFeedVoltageKv: Round(pfeVoltageKv, 2),
            OptimalLaunchPowerDbm: Round(optimalLaunchPowerDbm, 2),
            HealthStatus: healthStatus,
            SawtoothProfile: sawtooth);
    }

    public static LinkBudgetResponse ComputeForCable(SubseaCable cable)
    {
        ArgumentNullException.ThrowIfNull(cable);
        return Compute(new LinkBudgetRequest(
            CableId: cable.Id,
            CableLengthKm: cable.LengthKm,
            RepeaterSpacingKm: cable.RepeaterSpacingKm,
            AttenuationDbPerKm: cable.AttenuationDbPerKm,
            NoiseFigureDb: cable.NoiseFigureDb,
            LaunchPowerDbm: cable.DefaultLaunchPowerDbm,
            FiberPairs: cable.FiberPairs,
            BandMode: cable.BandMode));
    }

    public static CablesCatalogResponse BuildCatalog()
    {
        var summaries = new List<CableSummary>(SubseaCatalog.Cables.Count);
        var totalCapacity = 0.0;
        var totalLength = 0.0;

        foreach (var cable in SubseaCatalog.Cables)
        {
            var budget = ComputeForCable(cable);
            summaries.Add(new CableSummary(
                Cable: cable,
                NominalCapacityTbps: budget.TotalCableCapacityTbps,
                NominalGsnrDb: budget.TerminalGsnrDb,
                NominalRttMs: budget.RoundTripLatencyMs,
                RepeaterCount: budget.RepeaterCount));
            totalCapacity += budget.TotalCableCapacityTbps;
            totalLength += cable.LengthKm;
        }

        return new CablesCatalogResponse(
            Hubs: SubseaCatalog.Hubs,
            Cables: summaries,
            TotalGlobalCapacityTbps: Round(totalCapacity, 2),
            TotalSubseaLengthKm: Round(totalLength, 1));
    }

    public static string SelectModulationFormat(double gsnrDb) => gsnrDb switch
    {
        >= 19.5 => "PCS-64QAM",
        >= 15.0 => "PCS-16QAM",
        >= 11.5 => "8QAM",
        >= 8.0 => "QPSK",
        _ => "BPSK-DEGRADED"
    };

    public static void Validate(LinkBudgetRequest req)
    {
        if (req.CableLengthKm is < 100.0 or > 30000.0)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "CableLengthKm must be between 100 and 30000 km.");
        }

        if (req.RepeaterSpacingKm is < 30.0 or > 140.0)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "RepeaterSpacingKm must be between 30 and 140 km.");
        }

        if (req.AttenuationDbPerKm is < 0.12 or > 0.35)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "AttenuationDbPerKm must be between 0.12 and 0.35 dB/km.");
        }

        if (req.NoiseFigureDb is < 2.5 or > 10.0)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "NoiseFigureDb must be between 2.5 and 10.0 dB.");
        }

        if (req.LaunchPowerDbm is < -8.0 or > 8.0)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "LaunchPowerDbm must be between -8.0 and +8.0 dBm.");
        }

        if (req.FiberPairs is < 1 or > 48)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "FiberPairs must be between 1 and 48.");
        }

        if (req.SpliceMarginDb is < 0.0 or > 4.0)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "SpliceMarginDb must be between 0.0 and 4.0 dB.");
        }

        if (req.ImplementationPenaltyDb is < 0.0 or > 6.0)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "ImplementationPenaltyDb must be between 0.0 and 6.0 dB.");
        }
    }
}
