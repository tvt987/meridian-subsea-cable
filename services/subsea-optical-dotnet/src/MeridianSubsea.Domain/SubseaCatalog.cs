namespace MeridianSubsea.Domain;

public static class SubseaCatalog
{
    public static IReadOnlyList<LandingHub> Hubs { get; } =
    [
        new("NY", "New York (Wall Twp)", "US-NYC-CLS01", "North America East", 40.17, -74.03, 15),
        new("CRW", "Cornwall (Bude)", "UK-CRW-CLS02", "North Atlantic Europe", 50.83, -4.54, 15),
        new("MRS", "Marseille", "FR-MRS-CLS01", "Mediterranean Gateway", 43.29, 5.37, 15),
        new("SUZ", "Suez (Zafarana)", "EG-SUZ-CLS03", "Red Sea Chokepoint", 29.97, 32.55, 14),
        new("BOM", "Mumbai (Versova)", "IN-BOM-CLS04", "Arabian Sea Hub", 19.08, 72.82, 15),
        new("SGP", "Singapore (Tuas)", "SG-SGP-CLS01", "Malacca Core Hub", 1.30, 103.64, 15),
        new("TYO", "Tokyo (Chikura)", "JP-TYO-CLS02", "West Pacific Hub", 34.97, 139.95, 15),
        new("LAX", "Los Angeles (Hermosa)", "US-LAX-CLS05", "East Pacific Hub", 33.86, -118.40, 15)
    ];

    public static IReadOnlyList<SubseaCable> Cables { get; } =
    [
        new(
            Id: "CABLE-TA-NORTH",
            Name: "Meridian North Atlantic-1",
            FromHubId: "NY",
            ToHubId: "CRW",
            Corridor: CorridorId.TRANS_ATLANTIC,
            LengthKm: 5580.0,
            FiberPairs: 16,
            RepeaterSpacingKm: 72.0,
            AttenuationDbPerKm: 0.158,
            NoiseFigureDb: 4.5,
            DefaultLaunchPowerDbm: 0.0,
            BandMode: BandMode.C_PLUS_L_BAND,
            MaxDepthMeters: 4850.0,
            RepairVessel: "CS Sovereign",
            RepairHomePort: "Portland, UK",
            Waypoints:
            [
                new(40.17, -74.03),
                new(41.50, -61.00),
                new(44.20, -45.00),
                new(47.40, -28.00),
                new(49.60, -14.00),
                new(50.83, -4.54)
            ]),
        new(
            Id: "CABLE-TA-SOUTH",
            Name: "Meridian Atlantic-Med Express",
            FromHubId: "NY",
            ToHubId: "MRS",
            Corridor: CorridorId.TRANS_ATLANTIC,
            LengthKm: 6840.0,
            FiberPairs: 12,
            RepeaterSpacingKm: 75.0,
            AttenuationDbPerKm: 0.160,
            NoiseFigureDb: 4.5,
            DefaultLaunchPowerDbm: 0.0,
            BandMode: BandMode.C_PLUS_L_BAND,
            MaxDepthMeters: 5200.0,
            RepairVessel: "CS Global Sentinel",
            RepairHomePort: "Baltimore, US",
            Waypoints:
            [
                new(40.17, -74.03),
                new(37.80, -56.00),
                new(36.20, -34.00),
                new(35.95, -14.00),
                new(36.05, -5.50),
                new(39.40, 1.80),
                new(43.29, 5.37)
            ]),
        new(
            Id: "CABLE-EU-MED",
            Name: "Celtic-Gibraltar Marine Trunk",
            FromHubId: "CRW",
            ToHubId: "MRS",
            Corridor: CorridorId.EURO_MED,
            LengthKm: 2380.0,
            FiberPairs: 16,
            RepeaterSpacingKm: 68.0,
            AttenuationDbPerKm: 0.162,
            NoiseFigureDb: 4.5,
            DefaultLaunchPowerDbm: 0.0,
            BandMode: BandMode.C_PLUS_L_BAND,
            MaxDepthMeters: 3100.0,
            RepairVessel: "CS Pierre de Fermat",
            RepairHomePort: "Brest, FR",
            Waypoints:
            [
                new(50.83, -4.54),
                new(46.20, -9.80),
                new(39.00, -10.50),
                new(36.00, -5.60),
                new(38.90, 1.40),
                new(43.29, 5.37)
            ]),
        new(
            Id: "CABLE-MED-SUEZ",
            Name: "Levantine-Suez Optical Trunk",
            FromHubId: "MRS",
            ToHubId: "SUZ",
            Corridor: CorridorId.RED_SEA_BAB_EL_MANDEB,
            LengthKm: 2920.0,
            FiberPairs: 16,
            RepeaterSpacingKm: 70.0,
            AttenuationDbPerKm: 0.160,
            NoiseFigureDb: 4.5,
            DefaultLaunchPowerDbm: 0.0,
            BandMode: BandMode.C_PLUS_L_BAND,
            MaxDepthMeters: 3450.0,
            RepairVessel: "CS Raymond Croze",
            RepairHomePort: "La Seyne, FR",
            Waypoints:
            [
                new(43.29, 5.37),
                new(39.20, 11.40),
                new(35.80, 17.50),
                new(33.40, 25.40),
                new(31.40, 32.10),
                new(29.97, 32.55)
            ]),
        new(
            Id: "CABLE-REDSEA-BAB",
            Name: "Meridian Red Sea / Bab el-Mandeb",
            FromHubId: "SUZ",
            ToHubId: "BOM",
            Corridor: CorridorId.RED_SEA_BAB_EL_MANDEB,
            LengthKm: 4680.0,
            FiberPairs: 16,
            RepeaterSpacingKm: 70.0,
            AttenuationDbPerKm: 0.160,
            NoiseFigureDb: 4.5,
            DefaultLaunchPowerDbm: 0.0,
            BandMode: BandMode.C_PLUS_L_BAND,
            MaxDepthMeters: 3600.0,
            RepairVessel: "CS Rene Descartes",
            RepairHomePort: "Djibouti / Salalah",
            Waypoints:
            [
                new(29.97, 32.55),
                new(24.50, 36.40),
                new(18.20, 39.80),
                new(12.65, 43.35),
                new(13.10, 49.50),
                new(15.80, 60.20),
                new(19.08, 72.82)
            ]),
        new(
            Id: "CABLE-CAPE-BYPASS",
            Name: "Cape of Good Hope Ultra-Diversity",
            FromHubId: "CRW",
            ToHubId: "BOM",
            Corridor: CorridorId.CAPE_OF_GOOD_HOPE,
            LengthKm: 18450.0,
            FiberPairs: 12,
            RepeaterSpacingKm: 80.0,
            AttenuationDbPerKm: 0.156,
            NoiseFigureDb: 4.4,
            DefaultLaunchPowerDbm: 0.2,
            BandMode: BandMode.C_PLUS_L_BAND,
            MaxDepthMeters: 5450.0,
            RepairVessel: "CS Leon Thevenin",
            RepairHomePort: "Cape Town, ZA",
            Waypoints:
            [
                new(50.83, -4.54),
                new(37.50, -14.00),
                new(20.00, -19.50),
                new(4.00, -14.00),
                new(-14.00, 4.00),
                new(-35.20, 18.20),
                new(-32.00, 33.50),
                new(-18.00, 48.50),
                new(-2.00, 56.50),
                new(10.50, 65.00),
                new(19.08, 72.82)
            ]),
        new(
            Id: "CABLE-IO-TRUNK",
            Name: "Andaman-Malacca Express",
            FromHubId: "BOM",
            ToHubId: "SGP",
            Corridor: CorridorId.INDIAN_OCEAN,
            LengthKm: 4120.0,
            FiberPairs: 16,
            RepeaterSpacingKm: 72.0,
            AttenuationDbPerKm: 0.160,
            NoiseFigureDb: 4.5,
            DefaultLaunchPowerDbm: 0.0,
            BandMode: BandMode.C_PLUS_L_BAND,
            MaxDepthMeters: 4100.0,
            RepairVessel: "CS ASEAN Restorer",
            RepairHomePort: "Singapore, SG",
            Waypoints:
            [
                new(19.08, 72.82),
                new(10.20, 74.50),
                new(5.10, 81.80),
                new(6.20, 94.50),
                new(3.40, 100.40),
                new(1.30, 103.64)
            ]),
        new(
            Id: "CABLE-ASIA-RING",
            Name: "Kuroshio East-Asia Trunk",
            FromHubId: "SGP",
            ToHubId: "TYO",
            Corridor: CorridorId.TRANS_PACIFIC,
            LengthKm: 5340.0,
            FiberPairs: 16,
            RepeaterSpacingKm: 74.0,
            AttenuationDbPerKm: 0.160,
            NoiseFigureDb: 4.5,
            DefaultLaunchPowerDbm: 0.0,
            BandMode: BandMode.C_PLUS_L_BAND,
            MaxDepthMeters: 5100.0,
            RepairVessel: "CS KDD Cable Infinity",
            RepairHomePort: "Yokohama, JP",
            Waypoints:
            [
                new(1.30, 103.64),
                new(8.20, 109.40),
                new(16.50, 115.20),
                new(22.10, 121.80),
                new(28.50, 130.50),
                new(34.97, 139.95)
            ]),
        new(
            Id: "CABLE-TP-NORTH",
            Name: "Meridian North Pacific Express",
            FromHubId: "TYO",
            ToHubId: "LAX",
            Corridor: CorridorId.TRANS_PACIFIC,
            LengthKm: 9050.0,
            FiberPairs: 16,
            RepeaterSpacingKm: 75.0,
            AttenuationDbPerKm: 0.158,
            NoiseFigureDb: 4.5,
            DefaultLaunchPowerDbm: 0.0,
            BandMode: BandMode.C_PLUS_L_BAND,
            MaxDepthMeters: 6200.0,
            RepairVessel: "CS Responder",
            RepairHomePort: "Subic / Yokohama",
            Waypoints:
            [
                new(34.97, 139.95),
                new(41.50, 160.00),
                new(44.80, 179.50),
                new(44.20, -160.00),
                new(40.10, -138.00),
                new(33.86, -118.40)
            ]),
        new(
            Id: "CABLE-TP-SOUTH",
            Name: "Equatorial Pacific-Guam Bypass",
            FromHubId: "SGP",
            ToHubId: "LAX",
            Corridor: CorridorId.TRANS_PACIFIC,
            LengthKm: 14820.0,
            FiberPairs: 12,
            RepeaterSpacingKm: 82.0,
            AttenuationDbPerKm: 0.157,
            NoiseFigureDb: 4.4,
            DefaultLaunchPowerDbm: 0.2,
            BandMode: BandMode.C_PLUS_L_BAND,
            MaxDepthMeters: 5900.0,
            RepairVessel: "CS Reliance",
            RepairHomePort: "Honolulu, US",
            Waypoints:
            [
                new(1.30, 103.64),
                new(5.80, 120.50),
                new(13.40, 144.80),
                new(19.20, 168.00),
                new(21.40, -157.80),
                new(28.50, -136.00),
                new(33.86, -118.40)
            ]),
        new(
            Id: "CABLE-US-BACKBONE",
            Name: "Americas Bi-Coastal Express",
            FromHubId: "LAX",
            ToHubId: "NY",
            Corridor: CorridorId.AMERICAS_BRIDGE,
            LengthKm: 4480.0,
            FiberPairs: 24,
            RepeaterSpacingKm: 70.0,
            AttenuationDbPerKm: 0.165,
            NoiseFigureDb: 4.5,
            DefaultLaunchPowerDbm: 0.0,
            BandMode: BandMode.C_PLUS_L_BAND,
            MaxDepthMeters: 1200.0,
            RepairVessel: "CS Decisive",
            RepairHomePort: "Jacksonville, US",
            Waypoints:
            [
                new(33.86, -118.40),
                new(26.00, -113.50),
                new(14.00, -96.00),
                new(9.10, -79.60),
                new(22.50, -78.20),
                new(32.80, -76.50),
                new(40.17, -74.03)
            ])
    ];

    public static LandingHub? GetHub(string id) =>
        Hubs.FirstOrDefault(h => string.Equals(h.Id, id, StringComparison.OrdinalIgnoreCase));

    public static SubseaCable? GetCable(string id) =>
        Cables.FirstOrDefault(c => string.Equals(c.Id, id, StringComparison.OrdinalIgnoreCase));
}
