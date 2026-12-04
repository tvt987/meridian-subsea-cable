using System.Text.Json.Serialization;
using MeridianSubsea.Domain;

var builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
});

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.AllowAnyOrigin()
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

var app = builder.Build();
app.UseCors();

static IResult HealthHandler() => Results.Ok(new
{
    status = "healthy",
    service = "meridian-subsea-optical-api",
    version = "3.0.0",
    runtime = ".NET 10",
    hubs = SubseaCatalog.Hubs.Count,
    cables = SubseaCatalog.Cables.Count
});

app.MapGet("/health", HealthHandler);
app.MapGet("/api/v1/health", HealthHandler);

app.MapGet("/api/v1/cables", () => Results.Ok(OpticalLinkBudgetEngine.BuildCatalog()));

app.MapPost("/api/v1/link-budget", (LinkBudgetRequest request) =>
{
    try
    {
        var result = OpticalLinkBudgetEngine.Compute(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/fault-reroute", (FaultRerouteRequest request) =>
{
    try
    {
        var result = FaultRerouteEngine.Analyze(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/export-netconf", (ExportNetconfRequest request) =>
{
    try
    {
        var result = NetconfExportEngine.Generate(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/pfe-profile", (PfeProfileRequest request) =>
{
    try
    {
        var result = PfePowerEngine.Compute(request);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.Run();

public partial class Program;
