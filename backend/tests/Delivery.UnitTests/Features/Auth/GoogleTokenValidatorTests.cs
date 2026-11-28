using Delivery.Features.Auth.GoogleAuth;
using Delivery.Features.Common.Security;
using FluentAssertions;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace Delivery.UnitTests.Features.Auth;

public class GoogleTokenValidatorTests
{
    private static GoogleTokenValidator CreateValidator(string environmentName, string? googleClientId = null)
    {
        var mockHttpClientFactory = new Mock<IHttpClientFactory>();
        var configValues = new Dictionary<string, string?>();
        if (googleClientId is not null)
        {
            configValues["GOOGLE_CLIENT_ID"] = googleClientId;
        }

        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(configValues)
            .Build();

        var mockEnvironment = new Mock<IHostEnvironment>();
        mockEnvironment.Setup(e => e.EnvironmentName).Returns(environmentName);

        return new GoogleTokenValidator(
            mockHttpClientFactory.Object,
            configuration,
            mockEnvironment.Object,
            NullLogger<GoogleTokenValidator>.Instance);
    }

    [Fact]
    public async Task ValidateAsync_ShouldRejectDevMockToken_WhenEnvironmentIsProduction()
    {
        var validator = CreateValidator(Environments.Production, "client-id.apps.googleusercontent.com");

        var result = await validator.ValidateAsync("dev-mock-google:admin@empresa.com:Admin");

        result.IsFailure.Should().BeTrue();
        result.Error.Should().Be(AuthErrors.InvalidGoogleToken);
    }

    [Fact]
    public async Task ValidateAsync_ShouldAllowDevMockToken_WhenEnvironmentIsDevelopment()
    {
        var validator = CreateValidator(Environments.Development);

        var result = await validator.ValidateAsync("dev-mock-google:dev@mesafy.test:Usuario Dev");

        result.IsSuccess.Should().BeTrue();
        result.Value.Email.Should().Be("dev@mesafy.test");
        result.Value.Name.Should().Be("Usuario Dev");
    }

    [Fact]
    public async Task ValidateAsync_ShouldFailClosed_WhenGoogleClientIdIsMissingInProduction()
    {
        var validator = CreateValidator(Environments.Production, googleClientId: null);

        var result = await validator.ValidateAsync("real-looking-id-token");

        result.IsFailure.Should().BeTrue();
        result.Error.Should().Be(AuthErrors.InvalidGoogleToken);
    }
}
