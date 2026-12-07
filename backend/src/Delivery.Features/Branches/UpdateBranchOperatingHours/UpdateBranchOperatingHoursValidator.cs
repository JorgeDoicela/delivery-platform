using FluentValidation;

namespace Delivery.Features.Branches.UpdateBranchOperatingHours;

public sealed class UpdateBranchOperatingHoursValidator : AbstractValidator<UpdateBranchOperatingHoursCommand>
{
    private const string TimePattern = @"^([01]\d|2[0-3]):[0-5]\d$";

    public UpdateBranchOperatingHoursValidator()
    {
        RuleFor(x => x.BranchId)
            .GreaterThan(0)
            .WithMessage("El identificador de la sucursal debe ser un número entero positivo.");

        RuleFor(x => x.OpeningTime)
            .NotEmpty()
            .WithMessage("La hora de apertura es obligatoria.")
            .Matches(TimePattern)
            .WithMessage("La hora de apertura debe tener formato HH:mm de 24 horas (ej. 10:30).");

        RuleFor(x => x.ClosingTime)
            .NotEmpty()
            .WithMessage("La hora de cierre es obligatoria.")
            .Matches(TimePattern)
            .WithMessage("La hora de cierre debe tener formato HH:mm de 24 horas (ej. 21:30).");

        RuleFor(x => x)
            .Must(x => !string.Equals(x.OpeningTime?.Trim(), x.ClosingTime?.Trim(), StringComparison.Ordinal))
            .When(x => !string.IsNullOrWhiteSpace(x.OpeningTime) && !string.IsNullOrWhiteSpace(x.ClosingTime))
            .WithMessage("La hora de cierre no puede ser idéntica a la hora de apertura.");

        RuleFor(x => x.DeliveryRadiusKm)
            .InclusiveBetween(0.5, 200.0)
            .When(x => x.DeliveryRadiusKm.HasValue)
            .WithMessage("El radio de cobertura debe estar comprendido entre 0.5 km y 200 km.");

        RuleFor(x => x.BaseDeliveryFeeOverride)
            .InclusiveBetween(0.00m, 100.00m)
            .When(x => x.BaseDeliveryFeeOverride.HasValue)
            .WithMessage("La tarifa de envío por sucursal debe estar entre $0.00 y $100.00 USD.");

        RuleFor(x => x.MetaPixelIdOverride)
            .Matches(@"^\d{10,20}$")
            .When(x => !string.IsNullOrWhiteSpace(x.MetaPixelIdOverride))
            .WithMessage("El ID de Meta Pixel por sucursal debe contener únicamente entre 10 y 20 dígitos numéricos.");

        RuleForEach(x => x.SocialLinksOverride!)
            .ChildRules(link =>
            {
                link.RuleFor(l => l.Platform)
                    .NotEmpty().WithMessage("La plataforma de la red social es obligatoria.")
                    .MaximumLength(30);
                link.RuleFor(l => l.Url)
                    .NotEmpty().WithMessage("La URL de la red social es obligatoria.")
                    .Must(url => Uri.TryCreate(url, UriKind.Absolute, out var uri) &&
                                 (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
                    .WithMessage("La URL de la red social debe comenzar con http:// o https://.");
            })
            .When(x => x.SocialLinksOverride is not null);
    }
}
