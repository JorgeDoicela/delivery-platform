using Delivery.Core.Common;
using Delivery.Core.Contracts.Routing;
using Delivery.Features.Common.Handlers;
using FluentValidation;

namespace Delivery.Features.Tracking.GetDeliveryRoute;

public sealed record GetDeliveryRouteQuery(
    double OriginLat,
    double OriginLng,
    double DestLat,
    double DestLng
);

public sealed record DeliveryRouteResponse(
    double DistanceKm,
    int DurationMinutes,
    IReadOnlyList<double[]> Coordinates,
    string Source,
    bool IsEstimatedFallback
);

public sealed class GetDeliveryRouteValidator : AbstractValidator<GetDeliveryRouteQuery>
{
    public GetDeliveryRouteValidator()
    {
        RuleFor(x => x.OriginLat)
            .InclusiveBetween(-90.0, 90.0)
            .WithMessage("La latitud de origen debe estar entre -90 y 90.");

        RuleFor(x => x.OriginLng)
            .InclusiveBetween(-180.0, 180.0)
            .WithMessage("La longitud de origen debe estar entre -180 y 180.");

        RuleFor(x => x.DestLat)
            .InclusiveBetween(-90.0, 90.0)
            .WithMessage("La latitud de destino debe estar entre -90 y 90.");

        RuleFor(x => x.DestLng)
            .InclusiveBetween(-180.0, 180.0)
            .WithMessage("La longitud de destino debe estar entre -180 y 180.");
    }
}

public sealed class GetDeliveryRouteHandler : IHandler<GetDeliveryRouteQuery, Result<DeliveryRouteResponse>>
{
    private readonly IRoutingProvider _routingProvider;
    private readonly IValidator<GetDeliveryRouteQuery> _validator;

    public GetDeliveryRouteHandler(
        IRoutingProvider routingProvider,
        IValidator<GetDeliveryRouteQuery> validator)
    {
        _routingProvider = routingProvider;
        _validator = validator;
    }

    public async Task<Result<DeliveryRouteResponse>> Handle(
        GetDeliveryRouteQuery query,
        CancellationToken cancellationToken = default)
    {
        var validation = await _validator.ValidateAsync(query, cancellationToken);
        if (!validation.IsValid)
        {
            var first = validation.Errors[0];
            return Result.Failure<DeliveryRouteResponse>(new Error("Routing.InvalidCoordinates", first.ErrorMessage));
        }

        var route = await _routingProvider.GetRouteAsync(
            query.OriginLat,
            query.OriginLng,
            query.DestLat,
            query.DestLng,
            cancellationToken);

        return Result.Success(new DeliveryRouteResponse(
            DistanceKm: route.DistanceKm,
            DurationMinutes: route.DurationMinutes,
            Coordinates: route.GeometryCoordinates,
            Source: route.Source,
            IsEstimatedFallback: route.IsEstimatedFallback
        ));
    }
}
