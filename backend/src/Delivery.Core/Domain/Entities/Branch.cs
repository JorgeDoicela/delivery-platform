using Delivery.Core.Domain.Common;
using Delivery.Core.Domain.Enums;
using NetTopologySuite.Geometries;

namespace Delivery.Core.Domain.Entities;

public class Branch : IMustHaveTenant
{
    public int Id { get; set; }

    public Guid TenantId { get; set; }
    public Tenant Tenant { get; set; } = null!;

    public string Name { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;

    /// <summary>
    /// Ubicación física de la sucursal (Longitud, Latitud) en SRID 4326.
    /// </summary>
    public Point LocationPoint { get; set; } = null!;

    /// <summary>
    /// Polígono geométrico que delimita la cobertura exacta de reparto (SRID 4326).
    /// Evaluado mediante ST_Contains con índice GiST.
    /// </summary>
    public Polygon CoveragePolygon { get; set; } = null!;

    /// <summary>
    /// Radio de cobertura máximo de entrega en kilómetros mediante la fórmula de Haversine.
    /// Si es nulo o 0, la cobertura se evalúa principalmente por el polígono PostGIS.
    /// </summary>
    public double? DeliveryRadiusKm { get; set; }

    /// <summary>
    /// Indica si la sucursal exige validación estricta de cobertura (polígono o radio).
    /// Si es falso, atiende como fallback cuando no hay sucursal en cobertura directa.
    /// </summary>
    public bool IsCoverageStrict { get; set; } = true;

    /// <summary>
    /// Override por sucursal para el flujo de Cocina (KDS).
    /// null = heredar configuración de la marca (TenantSetting.EnableKitchenWorkflow);
    /// true = usar Cocina KDS; false = operar solo desde Mostrador.
    /// </summary>
    public bool? EnableKitchenWorkflowOverride { get; set; }

    /// <summary>
    /// Override por sucursal para entrega directa de pedidos Takeout en modo Solo Mostrador.
    /// null = heredar configuración de la marca (TenantSetting.AllowDirectCounterTakeoutDelivery).
    /// </summary>
    public bool? AllowDirectCounterTakeoutDeliveryOverride { get; set; }

    /// <summary>
    /// Override por sucursal para el modo de asignación de repartidores.
    /// null = heredar configuración de la marca (TenantSetting.DriverDispatchMode).
    /// </summary>
    public DriverDispatchMode? DriverDispatchModeOverride { get; set; }

    /// <summary>
    /// Override por sucursal para despacho directo de pedidos Delivery en modo Solo Mostrador.
    /// null = heredar configuración de la marca (TenantSetting.AllowDirectCounterDeliveryDispatch).
    /// </summary>
    public bool? AllowDirectCounterDeliveryDispatchOverride { get; set; }

    /// <summary>
    /// Override por sucursal para la tarifa base de envío a domicilio (USD).
    /// null = heredar la tarifa configurada en la marca (TenantSetting.BaseDeliveryFee).
    /// </summary>
    public decimal? BaseDeliveryFeeOverride { get; set; }

    /// <summary>
    /// Override JSON de redes sociales específicas de esta sucursal.
    /// null = heredar redes sociales configuradas a nivel de marca (TenantSetting.SocialLinksJson).
    /// </summary>
    public string? SocialLinksOverrideJson { get; set; }

    /// <summary>
    /// Override por sucursal del identificador numérico del píxel de Meta (10-20 dígitos).
    /// null = heredar el píxel configurado a nivel de marca (TenantSetting.MetaPixelId).
    /// </summary>
    public string? MetaPixelIdOverride { get; set; }

    /// <summary>
    /// Capacidad operativa máxima de pedidos admitidos por ventana de 20 minutos (throttling).
    /// </summary>
    public int MaxOrdersPerSlot { get; set; } = 15;

    /// <summary>
    /// Código de establecimiento asignado por el SRI (ej. "001" Matriz Norte, "002" Sucursal Sur).
    /// </summary>
    public string SriEstablishmentCode { get; set; } = "001";

    /// <summary>
    /// Código de punto de emisión SRI (ej. "001").
    /// </summary>
    public string SriEmissionPoint { get; set; } = "001";

    /// <summary>
    /// Próximo secuencial de facturación electrónica para esta sucursal.
    /// </summary>
    public int NextInvoiceSequence { get; set; } = 1;

    public string OpeningTime { get; set; } = "10:30";
    public string ClosingTime { get; set; } = "21:30";

    public bool IsActive { get; set; } = true;

    // Navegación
    public ICollection<Order> Orders { get; set; } = new List<Order>();
    public ICollection<BranchProduct> BranchProducts { get; set; } = new List<BranchProduct>();
}
