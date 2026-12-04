using System.Text.Json;
using System.Xml.Linq;
using MeridianSubsea.Domain;
using Xunit;

namespace MeridianSubsea.Tests;

public sealed class NetconfExportTests
{
    [Fact]
    public void GeneratesWellFormedNetconfXmlWithoutFault()
    {
        var res = NetconfExportEngine.Generate(new ExportNetconfRequest(
            CableId: "CABLE-TA-NORTH",
            Format: ExportFormat.NETCONF_XML));

        Assert.Equal(ExportFormat.NETCONF_XML, res.Format);
        Assert.Equal("application/xml", res.MimeType);
        Assert.EndsWith(".xml", res.Filename, StringComparison.Ordinal);

        var xml = XDocument.Parse(res.Payload);
        Assert.NotNull(xml.Root);
        Assert.Equal("rpc", xml.Root.Name.LocalName);
        Assert.Contains("CABLE-TA-NORTH-EDFA-CHAIN", res.Payload, StringComparison.Ordinal);
        Assert.DoesNotContain("optical-protection-switch", res.Payload, StringComparison.Ordinal);
    }

    [Fact]
    public void GeneratesWellFormedNetconfXmlWithRerouteProtectionSwitch()
    {
        var res = NetconfExportEngine.Generate(new ExportNetconfRequest(
            CableId: "CABLE-REDSEA-BAB",
            Format: ExportFormat.NETCONF_XML,
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1580.0,
            FaultType: FaultType.ANCHOR_DRAG,
            SourceHubId: "MRS",
            TargetHubId: "BOM"));

        var xml = XDocument.Parse(res.Payload);
        Assert.NotNull(xml.Root);
        Assert.Contains("optical-protection-switch", res.Payload, StringComparison.Ordinal);
        Assert.Contains("Cape of Good Hope", res.Payload, StringComparison.Ordinal);
        Assert.Contains("1580.0", res.Payload, StringComparison.Ordinal);
    }

    [Fact]
    public void GeneratesValidOpenConfigJsonWithOpticalParameters()
    {
        var res = NetconfExportEngine.Generate(new ExportNetconfRequest(
            CableId: "CABLE-TP-NORTH",
            Format: ExportFormat.OPENCONFIG_JSON,
            RepeaterSpacingKm: 65.0,
            NoiseFigureDb: 4.2,
            FiberPairs: 20,
            BandMode: BandMode.C_BAND));

        Assert.Equal("application/json", res.MimeType);
        using var doc = JsonDocument.Parse(res.Payload);
        var root = doc.RootElement;
        Assert.Equal("CABLE-TP-NORTH", root.GetProperty("cableId").GetString());
        Assert.Equal(4.2, root.GetProperty("opticalAmplifier").GetProperty("noiseFigureDb").GetDouble(), 2);
        Assert.Equal(20, root.GetProperty("terminalDevice").GetProperty("fiberPairs").GetInt32());
        Assert.Equal("C_BAND", root.GetProperty("terminalDevice").GetProperty("bandMode").GetString());
    }

    [Fact]
    public void GeneratesValidOpenConfigJsonWithProtectionRerouteBlock()
    {
        var res = NetconfExportEngine.Generate(new ExportNetconfRequest(
            CableId: "CABLE-REDSEA-BAB",
            Format: ExportFormat.OPENCONFIG_JSON,
            FaultCableId: "CABLE-REDSEA-BAB",
            FaultDistanceKm: 1450.0,
            SourceHubId: "MRS",
            TargetHubId: "BOM"));

        using var doc = JsonDocument.Parse(res.Payload);
        var reroute = doc.RootElement.GetProperty("protectionReroute");
        Assert.Equal("RESTORED_FULL_CAPACITY", reroute.GetProperty("rerouteStatus").GetString());
        Assert.Equal("CABLE-REDSEA-BAB", reroute.GetProperty("faultCableId").GetString());
    }

    [Fact]
    public void GeneratesValidOtdrFaultDispatchReportJson()
    {
        var res = NetconfExportEngine.Generate(new ExportNetconfRequest(
            CableId: "CABLE-TP-NORTH",
            Format: ExportFormat.OTDR_REPORT_JSON,
            FaultCableId: "CABLE-TP-NORTH",
            FaultDistanceKm: 2400.0,
            FaultType: FaultType.SEISMIC_TURBIDITY));

        Assert.Equal(ExportFormat.OTDR_REPORT_JSON, res.Format);
        Assert.EndsWith("-otdr-ticket.json", res.Filename, StringComparison.Ordinal);
        using var doc = JsonDocument.Parse(res.Payload);
        var root = doc.RootElement;
        Assert.Equal("Telcordia-SR-4731-COTDR-v3", root.GetProperty("standard").GetString());
        Assert.Equal("SEISMIC_TURBIDITY", root.GetProperty("faultType").GetString());
        Assert.Equal(2400.0, root.GetProperty("faultDistanceKm").GetDouble(), 1);
        Assert.True(root.GetProperty("marineRepairDispatch").GetProperty("pfeDeEnergizeRequired").GetBoolean());
    }

    [Fact]
    public void GeneratesDefaultOtdrReportWhenFaultCableNotExplicitlyProvided()
    {
        var res = NetconfExportEngine.Generate(new ExportNetconfRequest(
            CableId: "CABLE-TA-NORTH",
            Format: ExportFormat.OTDR_REPORT_JSON));

        using var doc = JsonDocument.Parse(res.Payload);
        Assert.Equal("CABLE-TA-NORTH", doc.RootElement.GetProperty("cableId").GetString());
        Assert.True(doc.RootElement.GetProperty("faultDistanceKm").GetDouble() > 1000.0);
    }

    [Fact]
    public void UnknownCableInExportThrowsArgumentException()
    {
        Assert.Throws<ArgumentException>(() => NetconfExportEngine.Generate(new ExportNetconfRequest(
            CableId: "UNKNOWN-CABLE")));
    }

    [Fact]
    public void UnknownFaultCableInExportThrowsArgumentException()
    {
        Assert.Throws<ArgumentException>(() => NetconfExportEngine.Generate(new ExportNetconfRequest(
            CableId: "CABLE-TA-NORTH",
            FaultCableId: "UNKNOWN-FAULT")));
    }
}
