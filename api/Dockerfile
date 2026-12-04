# syntax=docker/dockerfile:1
# Build from the repo root: docker build -f api/Dockerfile .
# (The Domain project embeds the shared rules from spec/, which lives outside api/.)

# ---- build: full SDK, restore (cached layer) then publish ----
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY api/global.json api/Directory.Build.props api/
COPY api/src/SafetyStop.Domain/SafetyStop.Domain.csproj api/src/SafetyStop.Domain/
COPY api/src/SafetyStop.Api/SafetyStop.Api.csproj api/src/SafetyStop.Api/
RUN dotnet restore api/src/SafetyStop.Api/SafetyStop.Api.csproj
COPY spec/constants.json spec/species.json spec/handles.json spec/quiz.json spec/
COPY api/src/ api/src/
RUN dotnet publish api/src/SafetyStop.Api/SafetyStop.Api.csproj -c Release -o /app --no-restore

# ---- runtime: ASP.NET runtime only, non-root ----
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "SafetyStop.Api.dll"]
