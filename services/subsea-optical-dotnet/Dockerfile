FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY Directory.Build.props ./
COPY MeridianSubsea.sln ./
COPY src/MeridianSubsea.Domain/MeridianSubsea.Domain.csproj src/MeridianSubsea.Domain/
COPY src/MeridianSubsea.Api/MeridianSubsea.Api.csproj src/MeridianSubsea.Api/
COPY tests/MeridianSubsea.Tests/MeridianSubsea.Tests.csproj tests/MeridianSubsea.Tests/
RUN dotnet restore MeridianSubsea.sln

COPY src/ src/
RUN dotnet publish src/MeridianSubsea.Api/MeridianSubsea.Api.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
ENV ASPNETCORE_URLS=http://+:8080
ENV DOTNET_EnableDiagnostics=0

COPY --from=build /app/publish ./
USER $APP_UID
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -fsS http://localhost:8080/api/v1/health || exit 1

ENTRYPOINT ["dotnet", "MeridianSubsea.Api.dll"]
