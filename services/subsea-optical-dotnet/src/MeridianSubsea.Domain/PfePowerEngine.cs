namespace MeridianSubsea.Domain;

public static class PfePowerEngine
{
    public const double DefaultTrunkCurrentAmp = 0.95;
    public const double DefaultConductorOhmPerKm = 0.92;
    public const double DefaultRepeaterVoltageDropV = 38.0;
    public const double DefaultShoreMaxKv = 15.0;

    public static void Validate(PfeProfileRequest req)
    {
        ArgumentNullException.ThrowIfNull(req);

        if (req.CableLengthKm is < 100.0 or > 30000.0)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "CableLengthKm must be between 100 and 30000 km.");
        }

        if (req.RepeaterSpacingKm is < 30.0 or > 140.0)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "RepeaterSpacingKm must be between 30 and 140 km.");
        }

        if (req.TrunkCurrentAmp is < 0.4 or > 2.2)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "TrunkCurrentAmp must be between 0.4 and 2.2 A.");
        }

        if (req.ConductorOhmPerKm is < 0.4 or > 2.0)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "ConductorOhmPerKm must be between 0.4 and 2.0 Ohm/km.");
        }

        if (req.RepeaterVoltageDropV is < 15.0 or > 80.0)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "RepeaterVoltageDropV must be between 15 and 80 V.");
        }

        if (req.ShuntFaultDistanceKm is not null &&
            (req.ShuntFaultDistanceKm.Value < 0.0 || req.ShuntFaultDistanceKm.Value > req.CableLengthKm))
        {
            throw new ArgumentOutOfRangeException(nameof(req), "ShuntFaultDistanceKm must lie within [0, CableLengthKm].");
        }

        if (req.ShuntResistanceOhm is < 0.0 or > 1000.0)
        {
            throw new ArgumentOutOfRangeException(nameof(req), "ShuntResistanceOhm must be between 0 and 1000 Ohm.");
        }
    }

    public static PfeProfileResponse Compute(PfeProfileRequest req)
    {
        Validate(req);

        var cable = !string.IsNullOrWhiteSpace(req.CableId)
            ? SubseaCatalog.GetCable(req.CableId)
            : null;
        var fromHub = cable is not null ? SubseaCatalog.GetHub(cable.FromHubId) : null;
        var toHub = cable is not null ? SubseaCatalog.GetHub(cable.ToHubId) : null;

        var lengthKm = req.CableLengthKm;
        var spacingKm = req.RepeaterSpacingKm;
        var spanCount = Math.Max(1, (int)Math.Ceiling(lengthKm / spacingKm));
        var repeaterCount = Math.Max(0, spanCount - 1);

        var currentAmp = req.TrunkCurrentAmp;
        var ohmPerKm = req.ConductorOhmPerKm;
        var repVoltageV = req.RepeaterVoltageDropV;
        var shuntResistanceOhm = req.ShuntResistanceOhm;

        var shoreAMaxKv = req.ShoreAMaxKv ?? fromHub?.MaxPowerFeedKv ?? DefaultShoreMaxKv;
        var shoreBMaxKv = req.ShoreBMaxKv ?? toHub?.MaxPowerFeedKv ?? DefaultShoreMaxKv;

        var totalCableResistanceOhm = ohmPerKm * lengthKm;
        var totalSystemVoltageV = (currentAmp * totalCableResistanceOhm) + (repeaterCount * repVoltageV);

        var shuntActive = req.ShuntFaultDistanceKm is not null;
        double shoreAVoltageV;
        double shoreBVoltageV;
        double virtualEarthKm;

        if (!shuntActive)
        {
            shoreAVoltageV = totalSystemVoltageV * 0.5;
            shoreBVoltageV = -totalSystemVoltageV * 0.5;
            virtualEarthKm = lengthKm * 0.5;
        }
        else
        {
            var xs = Math.Clamp(req.ShuntFaultDistanceKm!.Value, 0.0, lengthKm);
            var frac = lengthKm > 0.0 ? xs / lengthKm : 0.5;
            var repA = (int)Math.Round(repeaterCount * frac, MidpointRounding.AwayFromZero);
            var repB = repeaterCount - repA;
            var shuntDropHalf = currentAmp * shuntResistanceOhm * 0.5;

            shoreAVoltageV = (currentAmp * ohmPerKm * xs) + (repA * repVoltageV) + shuntDropHalf;
            shoreBVoltageV = -((currentAmp * ohmPerKm * (lengthKm - xs)) + (repB * repVoltageV) + shuntDropHalf);
            virtualEarthKm = xs;
        }

        var shoreAVoltageKv = shoreAVoltageV / 1000.0;
        var shoreBVoltageKv = shoreBVoltageV / 1000.0;
        var totalSystemVoltageKv = totalSystemVoltageV / 1000.0;

        var shoreAUtilizationPct = (Math.Abs(shoreAVoltageKv) / Math.Max(shoreAMaxKv, 1.0)) * 100.0;
        var shoreBUtilizationPct = (Math.Abs(shoreBVoltageKv) / Math.Max(shoreBMaxKv, 1.0)) * 100.0;
        var overvoltageTrip = Math.Abs(shoreAVoltageKv) > shoreAMaxKv || Math.Abs(shoreBVoltageKv) > shoreBMaxKv;
        var totalPowerKw = ((Math.Abs(shoreAVoltageV) + Math.Abs(shoreBVoltageV)) * currentAmp) / 1000.0;

        const int samples = 24;
        var distanceSet = new SortedSet<double>();
        for (var i = 0; i <= samples; i++)
        {
            distanceSet.Add(OpticalLinkBudgetEngine.Round((lengthKm * i) / samples, 1));
        }
        distanceSet.Add(OpticalLinkBudgetEngine.Round(virtualEarthKm, 1));

        var profile = new List<PfeProfilePoint>(distanceSet.Count);
        foreach (var d in distanceSet)
        {
            var isShuntPoint = shuntActive && Math.Abs(d - virtualEarthKm) < 0.25;
            double vKv;
            if (!shuntActive)
            {
                var t = lengthKm > 0.0 ? d / lengthKm : 0.0;
                vKv = shoreAVoltageKv + ((shoreBVoltageKv - shoreAVoltageKv) * t);
            }
            else if (d <= virtualEarthKm)
            {
                var t = virtualEarthKm > 1e-6 ? d / virtualEarthKm : 1.0;
                vKv = shoreAVoltageKv * (1.0 - t);
            }
            else
            {
                var rem = Math.Max(lengthKm - virtualEarthKm, 1e-6);
                var t = (d - virtualEarthKm) / rem;
                vKv = shoreBVoltageKv * t;
            }

            profile.Add(new PfeProfilePoint(
                DistanceKm: d,
                VoltageKv: OpticalLinkBudgetEngine.Round(vKv, 3),
                IsShuntPoint: isShuntPoint));
        }

        return new PfeProfileResponse(
            CableId: cable?.Id ?? (string.IsNullOrWhiteSpace(req.CableId) ? "CUSTOM-SUBSEA" : req.CableId.Trim()),
            CableLengthKm: OpticalLinkBudgetEngine.Round(lengthKm, 1),
            RepeaterCount: repeaterCount,
            TrunkCurrentAmp: OpticalLinkBudgetEngine.Round(currentAmp, 3),
            ConductorOhmPerKm: OpticalLinkBudgetEngine.Round(ohmPerKm, 3),
            RepeaterVoltageDropV: OpticalLinkBudgetEngine.Round(repVoltageV, 2),
            TotalCableResistanceOhm: OpticalLinkBudgetEngine.Round(totalCableResistanceOhm, 2),
            TotalSystemVoltageKv: OpticalLinkBudgetEngine.Round(totalSystemVoltageKv, 3),
            ShoreAVoltageKv: OpticalLinkBudgetEngine.Round(shoreAVoltageKv, 3),
            ShoreBVoltageKv: OpticalLinkBudgetEngine.Round(shoreBVoltageKv, 3),
            VirtualEarthDistanceKm: OpticalLinkBudgetEngine.Round(virtualEarthKm, 1),
            ShuntActive: shuntActive,
            ShuntFaultDistanceKm: shuntActive ? OpticalLinkBudgetEngine.Round(virtualEarthKm, 1) : null,
            ShoreAMaxKv: OpticalLinkBudgetEngine.Round(shoreAMaxKv, 1),
            ShoreBMaxKv: OpticalLinkBudgetEngine.Round(shoreBMaxKv, 1),
            ShoreAUtilizationPct: OpticalLinkBudgetEngine.Round(shoreAUtilizationPct, 1),
            ShoreBUtilizationPct: OpticalLinkBudgetEngine.Round(shoreBUtilizationPct, 1),
            OvervoltageTrip: overvoltageTrip,
            TotalPowerKw: OpticalLinkBudgetEngine.Round(totalPowerKw, 2),
            Profile: profile);
    }
}
