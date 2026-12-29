using System.Text;
using Azure.AI.OpenAI;
using Azure.Identity;
using Azure.Storage.Queues;
using System.IdentityModel.Tokens.Jwt;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Azure;
using Microsoft.Extensions.Caching.Hybrid;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Microsoft.Identity.Web;
using System.Threading.RateLimiting;
using Vole_Papillon_Damour.Application.Common.Interfaces.Authentication;
using Vole_Papillon_Damour.Application.Common.Interfaces.Persistence;
using Vole_Papillon_Damour.Application.Common.Interfaces.Services;
using Vole_Papillon_Damour.Application.Common.Models;
using Vole_Papillon_Damour.Application.Isbndb;
using Vole_Papillon_Damour.Application.Favorites;
using Vole_Papillon_Damour.Application.FairDigest.Common;
using Vole_Papillon_Damour.Infrastructure.AccountDeletion;
using Vole_Papillon_Damour.Infrastructure.Authentication;
using Vole_Papillon_Damour.Infrastructure.Extensions;
using Vole_Papillon_Damour.Infrastructure.Persistence;
using Vole_Papillon_Damour.Infrastructure.Persistence.Repositories;
using Vole_Papillon_Damour.Infrastructure.Services;
using Vole_Papillon_Damour.Infrastructure.Services.Bibliographic;
using Vole_Papillon_Damour.Infrastructure.Services.MediaNotices;
using Vole_Papillon_Damour.Application.MediaCatalog.Queries;
using Vole_Papillon_Damour.Infrastructure.Services.Isbndb;
using Vole_Papillon_Damour.Infrastructure.Services.BookAlerts;
using Vole_Papillon_Damour.Infrastructure.Services.FairDigest;
using Vole_Papillon_Damour.Infrastructure.Services.BlobService;
using Vole_Papillon_Damour.Infrastructure.Services.MemberCards;
using Vole_Papillon_Damour.Infrastructure.Services.Ai;
using Vole_Papillon_Damour.Infrastructure.Services.Recommendations;
using Vole_Papillon_Damour.Infrastructure.Services.Social;

namespace Vole_Papillon_Damour.Infrastructure;

public static class DependencyInjection
{
    private const string CompositeAuthenticationScheme = "Bearer";
    private const string EntraAuthenticationScheme = "Entra";
    private const string KeycloakAuthenticationScheme = "Keycloak";
    private const string LegacyAuthenticationScheme = "LegacyJwt";
    private const string EntraProvider = "Entra";
    private const string KeycloakProvider = "Keycloak";
    private const string KeycloakNameClaimType = "name";
    private const string KeycloakRoleClaimType = "roles";
    private const string AuthenticationProviderConfigurationKey = "Authentication:Provider";
    private const string KeycloakAuthorityConfigurationKey = "Authentication:Keycloak:Authority";
    private const string KeycloakAudienceConfigurationKey = "Authentication:Keycloak:Audience";
    private const string BearerPrefix = "Bearer ";
    private const string AzureBlobStorageConnectionStringName = "AzureBlobStorageConnectionString";
    private const string BookRecommendationQueueName = "book-recommendations";
    private const string ProjectDatabaseConnectionStringName = "ProjectDatabase";

    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration builderConfiguration,
        bool runMigrations = true,
        bool registerAuthentication = true,
        bool registerMemberCardTokens = true)
    {
        var connectionString = builderConfiguration.GetConnectionString(ProjectDatabaseConnectionStringName);

        if (registerAuthentication)
        {
            services.AddAuth(builderConfiguration);
        }

        services
            .AddDbContext<ProjectDbContext>(options =>
                options.UseSqlServer(connectionString)
                )
            .AddAzureServices(builderConfiguration)
            .AddStorageAccounts(builderConfiguration)
            .AddRepositories()
            .AddScoped<IProjectDbContext>(provider => provider.GetRequiredService<ProjectDbContext>());

        if (runMigrations)
        {
            services.AddMigration<ProjectDbContext>();
        }
        
        services.AddSingleton<IDateTimeProvider, DateTimeProvider>();
        services.AddScoped<IUserDeletionRetentionPolicy, NoRetainedSalesMovementsPolicy>();
        services.AddScoped<IAccountDeletionStore, AccountDeletionStore>();
        services.AddScoped<IBookAlertOutbox, BookAlertOutbox>();
        services.AddScoped<IInternalBookCodeIssuer, SqlServerInternalBookCodeIssuer>();
        services.Configure<BookAlertEmailOptions>(
            builderConfiguration.GetSection(BookAlertEmailOptions.SectionName));
        services.Configure<UnsubscribeTokenOptions>(
            builderConfiguration.GetSection(UnsubscribeTokenOptions.SectionName));
        services.AddSingleton<IUnsubscribeTokenService, UnsubscribeTokenService>();
        services.AddSingleton<IRandomIndexSource, CryptographicRandomIndexSource>();
        if (registerMemberCardTokens)
        {
            services.AddOptions<MemberCardTokenOptions>()
                .Bind(builderConfiguration.GetSection(MemberCardTokenOptions.SectionName))
                .Validate(options => MemberCardTokenOptions.TryDecodeSigningKey(options.SigningKey, out _),
                    "MemberCards:SigningKey must be a Base64 key of at least 32 bytes.")
                .ValidateOnStart();
            services.AddSingleton<IMemberCardTokenService, MemberCardTokenService>();
        }
        services.AddSingleton<IBookAlertEmailSender, BookAlertEmailSender>();
        services.AddSingleton<IFairDigestEmailRenderer, FairDigestEmailRenderer>();
        services.AddSingleton<IFairDigestEmailSender, FairDigestEmailSender>();
        services.Configure<EntraGraphOptions>(builderConfiguration.GetSection(EntraGraphOptions.SectionName));
        services.AddHttpClient<EntraGraphUserDirectory>((serviceProvider, client) =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<EntraGraphOptions>>().Value;
            client.Timeout = TimeSpan.FromMilliseconds(Math.Max(1, options.TimeoutMilliseconds));
        });
        services.AddScoped<IEntraUserDirectory>(provider => provider.GetRequiredService<EntraGraphUserDirectory>());
        services.AddScoped<IEntraAccountDirectory>(provider => provider.GetRequiredService<EntraGraphUserDirectory>());
        services.AddScoped<IEntraAccountPasswordResetDirectory>(provider => provider.GetRequiredService<EntraGraphUserDirectory>());
        services.Configure<BibliographicOptions>(
            builderConfiguration.GetSection(BibliographicOptions.SectionName));
        services.Configure<IsbndbOptions>(
            builderConfiguration.GetSection(IsbndbOptions.SectionName));
        services.AddOptions<FavoritesOptions>()
            .Bind(builderConfiguration.GetSection(FavoritesOptions.SectionName))
            .Validate(options => options.AccountMax is > 0 and <= 200,
                "Favorites:AccountMax must be between 1 and 200.")
            .Validate(options => options.LocalMax is > 0 and <= 50,
                "Favorites:LocalMax must be between 1 and 50.")
            .Validate(options => options.ReferencesPerVisitorPerDay > 0,
                "Favorites:ReferencesPerVisitorPerDay must be positive.")
            .Validate(options => options.ReferenceDailyIsbndbCredits >= 0,
                "Favorites:ReferenceDailyIsbndbCredits cannot be negative.")
            .ValidateOnStart();
        services.Configure<SocialImportOptions>(
            builderConfiguration.GetSection(SocialImportOptions.SectionName));
        services.AddOptions<FairDigestOptions>()
            .Bind(builderConfiguration.GetSection(FairDigestOptions.SectionName))
            .Validate(options => options.DaysBefore is >= 0 and <= 30,
                "FairDigest:DaysBefore must be between 0 and 30.")
            .Validate(options => options.SendHourParis is >= 0 and <= 23,
                "FairDigest:SendHourParis must be between 0 and 23.")
            .Validate(options => !string.IsNullOrWhiteSpace(options.Schedule),
                "FairDigest:Schedule is required.")
            .Validate(options => options.NewsMax is > 0 and <= 50,
                "FairDigest:NewsMax must be between 1 and 50.")
            .Validate(options => options.BackMax is > 0 and <= 50,
                "FairDigest:BackMax must be between 1 and 50.")
            .Validate(options => options.BackMinCount > 0,
                "FairDigest:BackMinCount must be positive.")
            .Validate(options => options.SoldOutMinSales > 0,
                "FairDigest:SoldOutMinSales must be positive.")
            .Validate(options => options.TopSellersCount > 0,
                "FairDigest:TopSellersCount must be positive.")
            .ValidateOnStart();
        services.Configure<InstagramOptions>(
            builderConfiguration.GetSection(InstagramOptions.SectionName));
        services.Configure<TitleGenerationOptions>(
            builderConfiguration.GetSection(TitleGenerationOptions.SectionName));
        services.AddOptions<RecommendationOptions>()
            .Configure(options => options.HeartThresholds = [])
            .Bind(builderConfiguration.GetSection(RecommendationOptions.SectionName))
            .PostConfigure(options =>
            {
                if (options.HeartThresholds is not { Length: > 0 })
                {
                    options.HeartThresholds = RecommendationOptions.DefaultHeartThresholds;
                }
            })
            .Validate(options =>
                    options.HeartThresholds is { Length: 5 } thresholds &&
                    thresholds.All(value => float.IsFinite(value) && value is > 0 and <= 1) &&
                    thresholds.Distinct().Count() == thresholds.Length &&
                    thresholds.SequenceEqual(thresholds.OrderBy(value => value)),
                "Recommendations:HeartThresholds must contain five distinct, increasing scores between 0 and 1.")
            .Validate(options => options.DefaultMinimumHearts is >= 1 and <= 4,
                "Recommendations:DefaultMinimumHearts must be between 1 and 4.")
            .ValidateOnStart();
        services.AddMemoryCache();
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<RateLimiter>(serviceProvider =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<IsbndbOptions>>().Value;
            var requestsPerSecond = Math.Max(1, options.RequestsPerSecond);
            return new TokenBucketRateLimiter(new TokenBucketRateLimiterOptions
            {
                TokenLimit = requestsPerSecond,
                TokensPerPeriod = requestsPerSecond,
                ReplenishmentPeriod = TimeSpan.FromSeconds(1),
                AutoReplenishment = true,
                QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                QueueLimit = 100
            });
        });
        services.AddScoped<IIsbndbQuotaGuard, IsbndbQuotaGuard>();
        services.AddSingleton<IRecommendationSettings, RecommendationSettings>();
        services.AddSingleton(provider => new QueueClient(
            builderConfiguration.GetConnectionString(AzureBlobStorageConnectionStringName),
            BookRecommendationQueueName,
            new QueueClientOptions { MessageEncoding = QueueMessageEncoding.Base64 }));
        services.AddSingleton<IBookRecommendationWorkQueue, AzureBookRecommendationWorkQueue>();
        services.AddScoped<IBookNeighborWriter, SqlBookNeighborWriter>();
        AddBookEmbeddings(services, builderConfiguration);
        services.AddSingleton<IMediaNoticeQuota, SqlMediaNoticeQuota>();
        services.AddSingleton<IMediaNoticeSearch, MediaNoticeSearch>();
        services.AddHttpClient("MediaNotices", client => client.Timeout = Timeout.InfiniteTimeSpan);
        services.AddHttpClient<IBnfSruClient, BnfSruClient>((serviceProvider, client) =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<BibliographicOptions>>().Value;
            client.Timeout = TimeSpan.FromMilliseconds(options.BnfTimeoutMilliseconds);
            client.DefaultRequestHeaders.UserAgent.ParseAdd(options.UserAgent);
        });
        services.AddHttpClient<IBibliographicNoticeReader, BibliographicNoticeReader>((serviceProvider, client) =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<BibliographicOptions>>().Value;
            client.Timeout = TimeSpan.FromMilliseconds(Math.Max(options.BnfTimeoutMilliseconds, options.OpenLibraryTimeoutMilliseconds) * 2);
            client.DefaultRequestHeaders.UserAgent.ParseAdd(options.UserAgent);
        });
        services.AddHttpClient<IBnfSruSearchClient, BnfSruSearchClient>((serviceProvider, client) =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<BibliographicOptions>>().Value;
            client.Timeout = TimeSpan.FromMilliseconds(options.BnfSearchTimeoutMilliseconds);
            client.DefaultRequestHeaders.UserAgent.ParseAdd(options.UserAgent);
        });
        services.AddHttpClient<IOpenLibraryClient, OpenLibraryClient>((serviceProvider, client) =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<BibliographicOptions>>().Value;
            client.Timeout = TimeSpan.FromMilliseconds(options.OpenLibraryTimeoutMilliseconds);
            client.DefaultRequestHeaders.UserAgent.ParseAdd(options.UserAgent);
        });
        services.AddHttpClient<IGoogleBooksClient, GoogleBooksClient>((serviceProvider, client) =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<BibliographicOptions>>().Value;
            client.Timeout = TimeSpan.FromMilliseconds(options.GoogleBooksTimeoutMilliseconds);
            client.DefaultRequestHeaders.UserAgent.ParseAdd(options.UserAgent);
        });
        services.AddHttpClient<IIsbndbClient, IsbndbClient>((serviceProvider, client) =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<IsbndbOptions>>().Value;
            client.BaseAddress = new Uri($"{options.BaseUrl.TrimEnd('/')}/");
            client.Timeout = TimeSpan.FromMilliseconds(Math.Max(1, options.TimeoutMilliseconds));
        }).RedactLoggedHeaders(["Authorization"]);
        services.AddHybridCache();
        services.AddScoped<IIsbndbLookupService>(serviceProvider =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<IsbndbOptions>>().Value;
            return new IsbndbLookupService(
                serviceProvider.GetRequiredService<IIsbndbClient>(),
                serviceProvider.GetRequiredService<HybridCache>(),
                TimeSpan.FromHours(Math.Max(1, options.LookupCacheHours)));
        });
        services.AddScoped<BibliographicMetadataResolver>();
        services.AddScoped<IBibliographicMetadataResolver>(provider =>
            new CachedBibliographicMetadataResolver(
                provider.GetRequiredService<BibliographicMetadataResolver>(),
                provider.GetRequiredService<HybridCache>()));
        services.AddScoped<BibliographicSearchService>();
        services.AddScoped<IBibliographicSearchService>(provider =>
            new CachedBibliographicSearchService(
                provider.GetRequiredService<BibliographicSearchService>(),
                provider.GetRequiredService<HybridCache>()));
        services.AddScoped<IActualityImportStore, ActualityImportStore>();
        AddActualityTitleGeneration(services, builderConfiguration);
        services.AddHttpClient<ISocialFeedClient, InstagramFeedClient>((serviceProvider, client) =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<InstagramOptions>>().Value;
            client.BaseAddress = new Uri(options.ApiBaseUrl);
            client.Timeout = TimeSpan.FromMilliseconds(options.TimeoutMilliseconds);
            client.DefaultRequestHeaders.UserAgent.ParseAdd(options.UserAgent);
        });
        services.AddHttpClient<IMediaDownloader, MediaDownloader>((serviceProvider, client) =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<InstagramOptions>>().Value;
            client.Timeout = TimeSpan.FromMilliseconds(options.TimeoutMilliseconds);
            client.DefaultRequestHeaders.UserAgent.ParseAdd(options.UserAgent);
        });
        
        return services;
    }

    private static void AddActualityTitleGeneration(
        IServiceCollection services,
        IConfiguration builderConfiguration)
    {
        var section = builderConfiguration.GetSection(TitleGenerationOptions.SectionName);
        var endpoint = section.GetValue<string>(nameof(TitleGenerationOptions.Endpoint));
        var deploymentName = section.GetValue<string>(nameof(TitleGenerationOptions.DeploymentName));

        if (string.IsNullOrWhiteSpace(endpoint) || string.IsNullOrWhiteSpace(deploymentName))
        {
            services.AddScoped<IActualityTitleGenerator, NoOpActualityTitleGenerator>();
            return;
        }

        services.AddSingleton<IChatClient>(serviceProvider =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<TitleGenerationOptions>>().Value;
            var azureOpenAiClient = new AzureOpenAIClient(
                new Uri(options.Endpoint),
                new DefaultAzureCredential());

            return azureOpenAiClient
                .GetChatClient(options.DeploymentName)
                .AsIChatClient();
        });
        services.AddScoped<IActualityTitleGenerator, FoundryActualityTitleGenerator>();
    }

    private static void AddBookEmbeddings(
        IServiceCollection services,
        IConfiguration builderConfiguration)
    {
        var section = builderConfiguration.GetSection(RecommendationOptions.SectionName);
        var endpoint = section.GetValue<string>(nameof(RecommendationOptions.Endpoint));
        var deploymentName = section.GetValue<string>(nameof(RecommendationOptions.EmbeddingDeploymentName));

        if (string.IsNullOrWhiteSpace(endpoint) || string.IsNullOrWhiteSpace(deploymentName))
        {
            services.AddScoped<IBookEmbeddingService, NoOpBookEmbeddingService>();
            return;
        }

        services.AddSingleton<IEmbeddingGenerator<string, Embedding<float>>>(serviceProvider =>
        {
            var options = serviceProvider.GetRequiredService<IOptions<RecommendationOptions>>().Value;
            return new AzureOpenAIClient(new Uri(options.Endpoint!), new DefaultAzureCredential())
                .GetEmbeddingClient(options.EmbeddingDeploymentName)
                .AsIEmbeddingGenerator();
        });
        services.AddScoped<IBookEmbeddingService, AzureOpenAiBookEmbeddingService>();
    }

    public static IServiceCollection AddBookMetadataEnrichmentProcessing(
        this IServiceCollection services)
    {
        services.AddSingleton<IBookMetadataEnrichmentQueue, BookMetadataEnrichmentQueue>();
        services.AddHostedService<BookMetadataEnrichmentBackgroundService>();
        return services;
    }
    
    private static IServiceCollection AddRepositories(
        this IServiceCollection services)
    {
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IProductRepository, ProductRepository>();
        services.AddScoped<IEventRepository, EventRepository>();
        services.AddScoped<IOrderRepository, OrderRepository>();
        services.AddScoped<IActualityRepository, ActualityRepository>();
        return services;
    }
    
    private static IServiceCollection AddAzureServices(
        this IServiceCollection services,
        IConfiguration builderConfiguration)
    {
        services.AddAzureClients(clientBuilder =>
        {
            // Blob Service
            string connectionString = builderConfiguration.GetConnectionString(AzureBlobStorageConnectionStringName) ?? string.Empty;
            clientBuilder.AddBlobServiceClient(connectionString);
        });
        return services;
    }
    
    private static IServiceCollection AddStorageAccounts(
        this IServiceCollection services,
        IConfiguration builderConfiguration)
    {
        var blobSettings = new BlobSettings();
        builderConfiguration.Bind(BlobSettings.SectionName, blobSettings);

        services.AddSingleton(Options.Create(blobSettings));
        services.AddSingleton<IBlobService, BlobService>();
        return services;
    }


    
    private static IServiceCollection AddAuth(
        this IServiceCollection services,
        IConfiguration builderConfiguration)
    {
        var jwtSettings = new JwtSettings();
        builderConfiguration.Bind(JwtSettings.SectionName, jwtSettings);

        var authenticationProvider = builderConfiguration[AuthenticationProviderConfigurationKey] ?? EntraProvider;
        var useKeycloakAsDefault = authenticationProvider.Equals(KeycloakProvider, StringComparison.OrdinalIgnoreCase);
        if (!useKeycloakAsDefault && !authenticationProvider.Equals(EntraProvider, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                $"{AuthenticationProviderConfigurationKey} must be either '{EntraProvider}' or '{KeycloakProvider}'.");
        }

        var keycloakAuthority = builderConfiguration[KeycloakAuthorityConfigurationKey];
        var keycloakAudience = builderConfiguration[KeycloakAudienceConfigurationKey];
        var hasKeycloakAuthority = !string.IsNullOrWhiteSpace(keycloakAuthority);
        var hasKeycloakAudience = !string.IsNullOrWhiteSpace(keycloakAudience);
        if (hasKeycloakAuthority != hasKeycloakAudience || (useKeycloakAsDefault && !hasKeycloakAuthority))
        {
            throw new InvalidOperationException(
                $"{KeycloakAuthorityConfigurationKey} and {KeycloakAudienceConfigurationKey} are required when {AuthenticationProviderConfigurationKey} is Keycloak.");
        }

        var keycloakConfigured = hasKeycloakAuthority && hasKeycloakAudience;
        var keycloakAuthorityIsValid = Uri.TryCreate(keycloakAuthority, UriKind.Absolute, out var keycloakAuthorityUri) &&
            (keycloakAuthorityUri.Scheme.Equals(Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase) ||
             (keycloakAuthorityUri.Scheme.Equals(Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase) &&
              keycloakAuthorityUri.IsLoopback));
        if (keycloakConfigured && !keycloakAuthorityIsValid)
        {
            throw new InvalidOperationException(
                $"{KeycloakAuthorityConfigurationKey} must use HTTPS, or HTTP on a loopback address for local development.");
        }

        var keycloakAuthorityIsHttp = keycloakAuthorityUri?.Scheme.Equals(
            Uri.UriSchemeHttp,
            StringComparison.OrdinalIgnoreCase) == true;
        var requireHttpsKeycloakMetadata = !keycloakAuthorityIsHttp;

        services.AddSingleton(Options.Create(jwtSettings));
        services.AddSingleton<IJwtGenerator, JwtGenerator>();
        services.AddSingleton<IHashPassword, HashPassword>();

        var authentication = services
            .AddAuthentication(options =>
            {
                options.DefaultAuthenticateScheme = CompositeAuthenticationScheme;
                options.DefaultChallengeScheme = CompositeAuthenticationScheme;
                options.DefaultScheme = CompositeAuthenticationScheme;
            })
            .AddPolicyScheme(CompositeAuthenticationScheme, null, options =>
            {
                options.ForwardDefaultSelector = context => SelectAuthenticationScheme(
                    context,
                    keycloakAuthority,
                    jwtSettings.Issuer,
                    useKeycloakAsDefault);
            });

        authentication.AddJwtBearer(LegacyAuthenticationScheme, options => options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidateAudience = true,
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,
                ValidIssuer = jwtSettings.Issuer,
                ValidAudience = jwtSettings.Audience,
                IssuerSigningKey = new SymmetricSecurityKey(
                    Encoding.UTF8.GetBytes(jwtSettings.Secret)
                    ),
                RoleClaimType = "role"
            });

        authentication.AddMicrosoftIdentityWebApi(
            builderConfiguration.GetSection("AzureAd"),
            EntraAuthenticationScheme);

        services.PostConfigure<JwtBearerOptions>(EntraAuthenticationScheme, options =>
        {
            // Keep Entra's standard `roles` claim name so ASP.NET Core role
            // policies can evaluate app roles such as `Administration`.
            options.MapInboundClaims = false;
            options.TokenValidationParameters.RoleClaimType = "roles";
        });

        if (keycloakConfigured)
        {
            authentication.AddJwtBearer(KeycloakAuthenticationScheme, options =>
            {
                options.Authority = keycloakAuthority;
                options.Audience = keycloakAudience;
                options.RequireHttpsMetadata = requireHttpsKeycloakMetadata;
                options.MapInboundClaims = false;
                options.TokenValidationParameters.NameClaimType = KeycloakNameClaimType;
                options.TokenValidationParameters.RoleClaimType = KeycloakRoleClaimType;
            });
        }

        return services;
    }

    private static string SelectAuthenticationScheme(
        HttpContext context,
        string? keycloakAuthority,
        string legacyIssuer,
        bool useKeycloakAsDefault)
    {
        var defaultScheme = useKeycloakAsDefault ? KeycloakAuthenticationScheme : EntraAuthenticationScheme;
        var authorization = context.Request.Headers.Authorization.ToString();
        if (!authorization.StartsWith(BearerPrefix, StringComparison.OrdinalIgnoreCase))
        {
            return defaultScheme;
        }

        var token = authorization[BearerPrefix.Length..].Trim();
        if (string.IsNullOrWhiteSpace(token))
        {
            return defaultScheme;
        }

        try
        {
            var issuer = new JwtSecurityTokenHandler().ReadJwtToken(token).Issuer;
            if (issuer.Contains(".ciamlogin.com", StringComparison.OrdinalIgnoreCase))
            {
                return EntraAuthenticationScheme;
            }

            if (!string.IsNullOrWhiteSpace(keycloakAuthority) &&
                issuer.TrimEnd('/').Equals(keycloakAuthority.TrimEnd('/'), StringComparison.OrdinalIgnoreCase))
            {
                return KeycloakAuthenticationScheme;
            }

            return issuer.Equals(legacyIssuer, StringComparison.OrdinalIgnoreCase)
                ? LegacyAuthenticationScheme
                : defaultScheme;
        }
        catch (ArgumentException)
        {
            return defaultScheme;
        }
    }
}
