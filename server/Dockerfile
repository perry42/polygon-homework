FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY Directory.Build.props ./
COPY src/MapApp.Api/MapApp.Api.csproj src/MapApp.Api/
RUN dotnet restore src/MapApp.Api/MapApp.Api.csproj
COPY src src
RUN dotnet publish src/MapApp.Api/MapApp.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
COPY --from=build /app .
ENV Urls=http://+:8080
USER app
EXPOSE 8080
ENTRYPOINT ["dotnet", "MapApp.Api.dll"]
