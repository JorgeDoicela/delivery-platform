using Delivery.Core.Domain.Policies;
using FluentAssertions;
using Xunit;

namespace Delivery.UnitTests.Domain;

public sealed class PaymentQrResolutionPolicyTests
{
    private sealed record StubQr(int Id, int? BranchId, bool IsActive);

    [Fact]
    public void ResolveForBranch_WhenBranchHasActiveSpecificQrs_ReturnsOnlyBranchSpecificQrs()
    {
        var items = new[]
        {
            new StubQr(1, null, true),
            new StubQr(2, 10, true),
            new StubQr(3, 10, true),
            new StubQr(4, 20, true)
        };

        var resolved = PaymentQrResolutionPolicy.ResolveForBranch(items, 10, q => q.IsActive, q => q.BranchId);

        resolved.Select(q => q.Id).Should().Equal(2, 3);
    }

    [Fact]
    public void ResolveForBranch_WhenBranchHasNoSpecificQrs_FallsBackToGlobalQrs()
    {
        var items = new[]
        {
            new StubQr(1, null, true),
            new StubQr(2, null, false),
            new StubQr(3, 20, true)
        };

        var resolved = PaymentQrResolutionPolicy.ResolveForBranch(items, 10, q => q.IsActive, q => q.BranchId);

        resolved.Select(q => q.Id).Should().Equal(1);
    }

    [Fact]
    public void ResolveForBranch_WhenBranchSpecificQrsAreInactive_FallsBackToGlobalQrs()
    {
        var items = new[]
        {
            new StubQr(1, null, true),
            new StubQr(2, 10, false)
        };

        var resolved = PaymentQrResolutionPolicy.ResolveForBranch(items, 10, q => q.IsActive, q => q.BranchId);

        resolved.Select(q => q.Id).Should().Equal(1);
    }

    [Fact]
    public void ResolveForBranch_WhenBranchIdIsNull_ReturnsOnlyActiveGlobalQrs()
    {
        var items = new[]
        {
            new StubQr(1, null, true),
            new StubQr(2, null, false),
            new StubQr(3, 10, true)
        };

        var resolved = PaymentQrResolutionPolicy.ResolveForBranch(items, null, q => q.IsActive, q => q.BranchId);

        resolved.Select(q => q.Id).Should().Equal(1);
    }
}
