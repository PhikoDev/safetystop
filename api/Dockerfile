# syntax=docker/dockerfile:1

# ---- build: full SDK, restore (cached layer) then publish ----
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY global.json Directory.Build.props ./
COPY src/SafetyStop.Domain/SafetyStop.Domain.csproj src/SafetyStop.Domain/
COPY src/SafetyStop.Api/SafetyStop.Api.csproj src/SafetyStop.Api/
RUN dotnet restore src/SafetyStop.Api/SafetyStop.Api.csproj
COPY src/ src/
RUN dotnet publish src/SafetyStop.Api/SafetyStop.Api.csproj -c Release -o /app --no-restore

# ---- runtime: ASP.NET runtime only, non-root ----
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "SafetyStop.Api.dll"]
