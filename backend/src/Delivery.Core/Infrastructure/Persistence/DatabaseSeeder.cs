using System.Text.Json;
using Delivery.Core.Domain.Entities;
using Delivery.Core.Domain.ValueObjects;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;

namespace Delivery.Core.Infrastructure.Persistence;

public static partial class DatabaseSeeder
{
    private static readonly GeometryFactory GeometryFactory = new(new PrecisionModel(), 4326);
    private static readonly string DefaultDevPasswordHash = BCrypt.Net.BCrypt.EnhancedHashPassword(
        Environment.GetEnvironmentVariable("INITIAL_ADMIN_PASSWORD") ?? "Admin123!", 11);

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = false
    };

    public static async Task SeedAsync(AppDbContext context)
    {
        // 1. Semilla de Roles del Sistema (Globales)
        if (!await context.Roles.AnyAsync())
        {
            var roles = new List<Role>
            {
                new() { Id = Role.SuperAdmin, Name = "SuperAdmin", Description = "Administrador global de la plataforma SaaS" },
                new() { Id = Role.TenantAdmin, Name = "TenantAdmin", Description = "Dueño / Gerente de la marca" },
                new() { Id = Role.BranchManager, Name = "BranchManager", Description = "Administrador de sucursal local" },
                new() { Id = Role.Cashier, Name = "Cashier", Description = "Cajero de salón / mostrador" },
                new() { Id = Role.KitchenStaff, Name = "KitchenStaff", Description = "Personal de cocina y pantallas KDS" },
                new() { Id = Role.Driver, Name = "Driver", Description = "Repartidor motorizado" },
                new() { Id = Role.Customer, Name = "Customer", Description = "Cliente registrado de la tienda web" }
            };

            await context.Roles.AddRangeAsync(roles);
            await context.SaveChangesAsync();
        }

        // 2. SuperAdmin Global de la Plataforma SaaS (TenantId == null)
        var globalAdmin = await context.Users
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => u.Email == "jorge@admin.com" && u.TenantId == null);

        if (globalAdmin == null)
        {
            globalAdmin = new User
            {
                TenantId = null,
                Email = "jorge@admin.com",
                FullName = "Jorge - Super Administrador SaaS",
                Phone = "0999999999",
                PasswordHash = DefaultDevPasswordHash,
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            };
            await context.Users.AddAsync(globalAdmin);
            await context.SaveChangesAsync();

            await context.UserRoles.AddAsync(new UserRole
            {
                UserId = globalAdmin.Id,
                RoleId = Role.SuperAdmin,
                BranchId = null
            });
            await context.SaveChangesAsync();
        }

        // 3. Semilla de Tenant #1: La Granjita Asadero y Tenants Adicionales
        await SeedLaGranjitaTenantAsync(context);
        await SeedSecondaryTenantsAsync(context);
    }

    private static async Task SeedLaGranjitaTenantAsync(AppDbContext context)
    {
        var defaultHeroSlides = new List<TenantHeroSlide>
        {
            new()
            {
                Id = "slide-granjita-1",
                Badge = "Asadero Ecuatoriano",
                Title = "POLLO ASADO RECIÉN HECHO",
                Subtitle = "Pollo entero, medio pollo o porciones personales con consomé, arroz, menestra, papas fritas, ensalada fresca y salsas.",
                CtaText = "ORDENA AQUÍ",
                CtaHref = "#catalogo",
                ImageUrl = "/images/tenants/la-granjita/banners/hero-pollo-brasa.webp",
                DisplayOrder = 1,
                IsActive = true
            },
            new()
            {
                Id = "slide-granjita-2",
                Badge = "Para Compartir",
                Title = "COMBO FAMILIAR Y PROMOCIONES",
                Subtitle = "Desde el Combo Familiar ($13) hasta nuestra Promoción 2x1 de 2 pollos + papas ($20.50), listos para llevar o recibir a domicilio.",
                CtaText = "ORDENA AQUÍ",
                CtaHref = "#catalogo",
                ImageUrl = "/images/tenants/la-granjita/banners/hero-combo-familiar.webp",
                DisplayOrder = 2,
                IsActive = true
            },
            new()
            {
                Id = "slide-granjita-3",
                Badge = "Favorito del Día",
                Title = "CUARTO DE POLLO Y COMBO PERSONAL",
                Subtitle = "Con consomé, arroz, menestra, papas fritas, ensalada y cola personal. Disponible para servirte en el local o para llevar.",
                CtaText = "ORDENA AQUÍ",
                CtaHref = "#catalogo",
                ImageUrl = "/images/tenants/la-granjita/banners/hero-combo-personal.webp",
                DisplayOrder = 3,
                IsActive = true
            }
        };

        var defaultPromos = new List<TenantPromoBanner>
        {
            new()
            {
                Id = "promo-granjita-1",
                Title = "Sabor de Asadero Ecuatoriano",
                Subtitle = "Pollo asado al punto cada día en Guamaní, servido caliente con consomé, arroz, menestra casera, papas fritas y ensalada fresca.",
                CtaText = "Ver Menú",
                CtaHref = "#catalogo",
                ImageUrl = "/images/tenants/la-granjita/banners/promo-receta-tradicional.webp",
                ThemeVariant = "slate",
                DisplayOrder = 1,
                IsActive = true
            },
            new()
            {
                Id = "promo-granjita-2",
                Title = "SERVIRSE, LLEVAR O A DOMICILIO",
                Subtitle = "Disfruta en nuestro local de Guamaní o haz tu pedido en línea para retirar sin filas o recibir directamente en tu casa.",
                CtaText = "Ver Combos",
                CtaHref = "#catalogo",
                ImageUrl = "/images/tenants/la-granjita/banners/promo-hecho-a-la-brasa.webp",
                ThemeVariant = "dark",
                DisplayOrder = 2,
                IsActive = true
            }
        };

        var tenant = await context.Tenants
            .IgnoreQueryFilters()
            .Include(t => t.Settings)
            .FirstOrDefaultAsync(t => t.Slug == "la-granjita");

        if (tenant == null)
        {
            tenant = new Tenant
            {
                Slug = "la-granjita",
                Name = "La Granjita",
                Tagline = "Asadero",
                Description = "Pollo asado tradicional ecuatoriano en Guamaní, Quito Sur. Combos familiares, medios, cuartos, personales y extras con pedido directo sin intermediarios.",
                HeroSubtitle = "Combos completos con consomé, arroz, menestra, papas fritas, ensalada fresca y salsas",
                BusinessName = "Asadero La Granjita Cia. Ltda.",
                TaxId = "1754455341001",
                BrandPrimaryColor = "#E4002B",
                BrandPrimaryHoverColor = "#C40024",
                BrandAccentColor = "#F59E0B",
                ContactPhone = "+593981772784",
                ContactEmail = "pedidos@lagranjita.com",
                LogoUrl = "/images/tenants/la-granjita/identidad/logo.png",
                IsActive = true,
                CreatedAt = DateTime.UtcNow
            };

            await context.Tenants.AddAsync(tenant);
            await context.SaveChangesAsync();
        }
        else
        {
            if (string.IsNullOrWhiteSpace(tenant.Tagline)) tenant.Tagline = "Asadero";
            if (string.IsNullOrWhiteSpace(tenant.Description))
                tenant.Description = "Pollo asado tradicional ecuatoriano en Guamaní, Quito Sur. Combos familiares, medios, cuartos, personales y extras con pedido directo sin intermediarios.";
            if (string.IsNullOrWhiteSpace(tenant.HeroSubtitle))
                tenant.HeroSubtitle = "Combos completos con consomé, arroz, menestra, papas fritas, ensalada fresca y salsas";
            if (string.IsNullOrWhiteSpace(tenant.BrandPrimaryHoverColor)) tenant.BrandPrimaryHoverColor = "#C40024";
            if (string.IsNullOrWhiteSpace(tenant.BrandAccentColor)) tenant.BrandAccentColor = "#F59E0B";
            if (string.IsNullOrWhiteSpace(tenant.ContactPhone) ||
                tenant.ContactPhone == "0987654321" ||
                tenant.ContactPhone == "+593999773825")
                tenant.ContactPhone = "+593981772784";
            if (string.IsNullOrWhiteSpace(tenant.ContactEmail)) tenant.ContactEmail = "pedidos@lagranjita.com";
            if (string.IsNullOrWhiteSpace(tenant.LogoUrl) || tenant.LogoUrl.StartsWith("/images/identidad/", StringComparison.OrdinalIgnoreCase))
                tenant.LogoUrl = "/images/tenants/la-granjita/identidad/logo.png";
            await context.SaveChangesAsync();
        }

        var settings = await context.TenantSettings
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(ts => ts.TenantId == tenant.Id);

        if (settings == null)
        {
            var defaultSocialLinks = new List<Delivery.Core.Domain.ValueObjects.TenantSocialLink>
            {
                new()
                {
                    Platform = "tiktok",
                    Url = "https://www.tiktok.com/@asaderolagranjitaecuador?_r=1&_t=ZS-9C1ZIx3Pw8r",
                    Label = "TikTok",
                    Handle = "@asaderolagranjitaecuador",
                    IsActive = true
                },
                new()
                {
                    Platform = "facebook",
                    Url = "https://www.facebook.com/share/1ETj8zvrih/",
                    Label = "Facebook",
                    Handle = "Asadero La Granjita",
                    IsActive = true
                },
                new()
                {
                    Platform = "instagram",
                    Url = "https://www.instagram.com/asaderolagranjita?gwpx=cDcxd2xiazUwcmoz",
                    Label = "Instagram",
                    Handle = "@asaderolagranjita",
                    IsActive = true
                }
            };

            settings = new TenantSetting
            {
                TenantId = tenant.Id,
                CustomDomain = "asaderolagranjita.com",
                CurrencyCode = "USD",
                SriEnvironment = "PRUEBAS",
                BaseDeliveryFee = 1.50m,
                EnableDelivery = true,
                EnableTakeout = true,
                EnableDineIn = true,
                EnableKitchenWorkflow = false,
                AllowDirectCounterTakeoutDelivery = true,
                DriverDispatchMode = Delivery.Core.Domain.Enums.DriverDispatchMode.AutoAssignAvailableDriver,
                AllowDirectCounterDeliveryDispatch = true,
                AcceptsCash = true,
                AcceptsBankTransfer = true,
                AcceptsCard = false,
                AllowCustomBilling = false,
                BankName = "Banco Pichincha",
                BankAccountType = "Cuenta Corriente",
                BankAccountNumber = "2100456789",
                BankAccountHolder = "Asadero La Granjita Cia. Ltda.",
                BankAccountTaxId = "1754455341001",
                LandingLayoutTemplate = "asadero-clasico",
                QuickLinksEnabled = true,
                MetaPixelId = "1045576508586548",
                HeroSlidesJson = JsonSerializer.Serialize(defaultHeroSlides, JsonOptions),
                PromotionalBannersJson = JsonSerializer.Serialize(defaultPromos, JsonOptions),
                SocialLinksJson = JsonSerializer.Serialize(defaultSocialLinks, JsonOptions)
            };

            await context.TenantSettings.AddAsync(settings);
            await context.SaveChangesAsync();
        }
        else
        {
            var needsSave = false;
            if (string.IsNullOrWhiteSpace(settings.CustomDomain) ||
                string.Equals(settings.CustomDomain, "asaderolagranjita.doicela.dev", StringComparison.OrdinalIgnoreCase))
            {
                settings.CustomDomain = "asaderolagranjita.com";
                needsSave = true;
            }

            if (settings.BaseDeliveryFee <= 0m)
            {
                settings.BaseDeliveryFee = 1.50m;
                needsSave = true;
            }

            if (!settings.EnableWhatsAppBot)
            {
                settings.EnableWhatsAppBot = true;
                needsSave = true;
            }

            if (!settings.RequireDataProtectionConsent)
            {
                settings.RequireDataProtectionConsent = true;
                needsSave = true;
            }

            if (settings.EnableKitchenWorkflow)
            {
                settings.EnableKitchenWorkflow = false;
                needsSave = true;
            }

            if (!settings.AllowDirectCounterTakeoutDelivery)
            {
                settings.AllowDirectCounterTakeoutDelivery = true;
                needsSave = true;
            }

            if (!settings.AcceptsBankTransfer)
            {
                settings.AcceptsBankTransfer = true;
                needsSave = true;
            }

            if (settings.AllowCustomBilling)
            {
                settings.AllowCustomBilling = false;
                needsSave = true;
            }

            if (string.IsNullOrWhiteSpace(settings.MetaPixelId))
            {
                settings.MetaPixelId = "1045576508586548";
                needsSave = true;
            }

            if (string.IsNullOrWhiteSpace(settings.HeroSlidesJson) || settings.HeroSlidesJson == "[]")
            {
                settings.HeroSlidesJson = JsonSerializer.Serialize(defaultHeroSlides, JsonOptions);
                needsSave = true;
            }
            else if (settings.HeroSlidesJson.Contains("/images/banners/"))
            {
                settings.HeroSlidesJson = settings.HeroSlidesJson.Replace("/images/banners/", "/images/tenants/la-granjita/banners/");
                needsSave = true;
            }

            if (string.IsNullOrWhiteSpace(settings.PromotionalBannersJson) || settings.PromotionalBannersJson == "[]")
            {
                settings.PromotionalBannersJson = JsonSerializer.Serialize(defaultPromos, JsonOptions);
                needsSave = true;
            }
            else if (settings.PromotionalBannersJson.Contains("/images/banners/"))
            {
                settings.PromotionalBannersJson = settings.PromotionalBannersJson.Replace("/images/banners/", "/images/tenants/la-granjita/banners/");
                needsSave = true;
            }

            if (string.IsNullOrWhiteSpace(settings.SocialLinksJson) || settings.SocialLinksJson == "[]")
            {
                var defaultSocialLinks = new List<Delivery.Core.Domain.ValueObjects.TenantSocialLink>
                {
                    new()
                    {
                        Platform = "tiktok",
                        Url = "https://www.tiktok.com/@asaderolagranjitaecuador?_r=1&_t=ZS-9C1ZIx3Pw8r",
                        Label = "TikTok",
                        Handle = "@asaderolagranjitaecuador",
                        IsActive = true
                    },
                    new()
                    {
                        Platform = "facebook",
                        Url = "https://www.facebook.com/share/1ETj8zvrih/",
                        Label = "Facebook",
                        Handle = "Asadero La Granjita",
                        IsActive = true
                    },
                    new()
                    {
                        Platform = "instagram",
                        Url = "https://www.instagram.com/asaderolagranjita?gwpx=cDcxd2xiazUwcmoz",
                        Label = "Instagram",
                        Handle = "@asaderolagranjita",
                        IsActive = true
                    }
                };
                settings.SocialLinksJson = JsonSerializer.Serialize(defaultSocialLinks, JsonOptions);
                needsSave = true;
            }

            if (needsSave)
            {
                await context.SaveChangesAsync();
            }
        }

        var hasLaGranjitaQr = await context.TenantPaymentQrs
            .IgnoreQueryFilters()
            .AnyAsync(q => q.TenantId == tenant.Id);

        if (!hasLaGranjitaQr)
        {
            var now = DateTime.UtcNow;
            await context.TenantPaymentQrs.AddAsync(new TenantPaymentQr
            {
                TenantId = tenant.Id,
                BranchId = null,
                Provider = "Deuna",
                Label = "Deuna - La Granjita",
                AccountHolder = "Asadero La Granjita Cia. Ltda.",
                Instructions = "Escanea este código desde tu app Deuna o Banca Móvil Pichincha y comparte tu comprobante.",
                ImageUrl = "/images/tenants/la-granjita/pagos/qr-rojo-la-granjita.png",
                DisplayOrder = 0,
                IsActive = true,
                CreatedAt = now,
                UpdatedAt = now
            });
            await context.SaveChangesAsync();
        }

        // Sucursal única y Geocerca PostGIS (establecimiento SRI 001 - Guamaní)
        // Delimitación integral del Distrito Metropolitano de Quito (DMQ) que cubre
        // Norte (Calderón, Carcelén, Pomasqui, San Antonio), Centro y Valles (Cumbayá, Tumbaco, Los Chillos)
        // y Sur (Guamaní, Quitumbe, Cutuglagua, Chillogallo).
        var quitoDmqPolygon = GeometryFactory.CreatePolygon(new[]
        {
            new Coordinate(-78.5800, 0.0800),   // Noroccidente (Pomasqui / San Antonio)
            new Coordinate(-78.3600, 0.0800),   // Nororiente (Calderón / Carapungo)
            new Coordinate(-78.2600, -0.1600),  // Nororiente Valles (Tumbaco / Puembo / Pifo)
            new Coordinate(-78.3400, -0.4200),  // Suroriente (Valle de Los Chillos / Amaguaña)
            new Coordinate(-78.5600, -0.4200),  // Extremo Sur (Guamaní sur / Cutuglagua)
            new Coordinate(-78.6200, -0.3400),  // Suroccidente (Chillogallo alto)
            new Coordinate(-78.5800, -0.1500),  // Occidente Centro (Laderas Pichincha)
            new Coordinate(-78.5800, 0.0800)    // Cierre
        });

        var branches = await context.Branches
            .IgnoreQueryFilters()
            .Where(b => b.TenantId == tenant.Id)
            .OrderBy(b => b.Id)
            .ToListAsync();

        if (branches.Count == 0)
        {
            var branch1Location = GeometryFactory.CreatePoint(new Coordinate(-78.557082, -0.332280));

            branches = new List<Branch>
            {
                new()
                {
                    TenantId = tenant.Id,
                    Name = "Guamaní",
                    Address = "Clodoveo Carrión, Sector Guamaní (Quito Sur)",
                    Phone = "+593981772784",
                    LocationPoint = branch1Location,
                    CoveragePolygon = quitoDmqPolygon,
                    DeliveryRadiusKm = 35.0,
                    IsCoverageStrict = true,
                    MaxOrdersPerSlot = 15,
                    SriEstablishmentCode = "001",
                    SriEmissionPoint = "001",
                    NextInvoiceSequence = 1,
                    OpeningTime = "11:30",
                    ClosingTime = "21:30",
                    IsActive = true
                }
            };

            await context.Branches.AddRangeAsync(branches);
            await context.SaveChangesAsync();
        }
        else
        {
            // Sincronización de la geocerca de Quito, radio de cobertura y horario oficial (11:30 - 21:30) para La Granjita
            foreach (var b in branches)
            {
                b.CoveragePolygon = quitoDmqPolygon;
                b.DeliveryRadiusKm = 35.0;
                b.IsCoverageStrict = true;
                if (string.IsNullOrWhiteSpace(b.OpeningTime) || b.OpeningTime == "10:30")
                {
                    b.OpeningTime = "11:30";
                }
                if (string.IsNullOrWhiteSpace(b.Phone) ||
                    b.Phone == "0987654321" ||
                    b.Phone == "+593999773825")
                {
                    b.Phone = "+593981772784";
                }
                if (string.IsNullOrWhiteSpace(b.ClosingTime))
                {
                    b.ClosingTime = "21:30";
                }
            }
            await context.SaveChangesAsync();

            // Limpieza de sucursal obsoleta/demo 'Sucursal #2 (Sur)' en bases de datos existentes
            var obsoleteBranches = branches.Where(b => b.Name.Contains("Sucursal #2") || b.SriEstablishmentCode == "002").ToList();
            foreach (var obsolete in obsoleteBranches)
            {
                var hasOrders = await context.Orders.IgnoreQueryFilters().AnyAsync(o => o.BranchId == obsolete.Id);
                if (!hasOrders)
                {
                    var relatedTables = await context.DiningTables.IgnoreQueryFilters().Where(dt => dt.BranchId == obsolete.Id).ToListAsync();
                    context.DiningTables.RemoveRange(relatedTables);

                    var relatedBranchProducts = await context.BranchProducts.IgnoreQueryFilters().Where(bp => bp.BranchId == obsolete.Id).ToListAsync();
                    context.BranchProducts.RemoveRange(relatedBranchProducts);

                    var relatedMovements = await context.InventoryMovements.IgnoreQueryFilters().Where(im => im.BranchId == obsolete.Id).ToListAsync();
                    context.InventoryMovements.RemoveRange(relatedMovements);

                    var relatedInventory = await context.InventoryItems.IgnoreQueryFilters().Where(ii => ii.BranchId == obsolete.Id).ToListAsync();
                    context.InventoryItems.RemoveRange(relatedInventory);

                    context.Branches.Remove(obsolete);
                    await context.SaveChangesAsync();
                    branches.Remove(obsolete);
                }
            }
        }

        var primaryBranch = branches[0];

        await SeedOperationalUsersAsync(context, tenant.Id, primaryBranch.Id, "lagranjita.com", includeKitchenStaff: settings.EnableKitchenWorkflow);

        var defaultTableNames = Enumerable.Range(1, 8).Select(i => $"Mesa {i}").ToArray();

        foreach (var branch in branches)
        {
            var existingTableNames = await context.DiningTables.IgnoreQueryFilters()
                .Where(dt => dt.BranchId == branch.Id)
                .Select(dt => dt.Name)
                .ToListAsync();

            var existingSet = new HashSet<string>(existingTableNames, StringComparer.OrdinalIgnoreCase);
            var tablesToAdd = defaultTableNames
                .Where(name => !existingSet.Contains(name))
                .Select(name => new DiningTable
                {
                    TenantId = tenant.Id,
                    BranchId = branch.Id,
                    Name = name,
                    IsActive = true
                })
                .ToList();

            if (tablesToAdd.Count > 0)
            {
                await context.DiningTables.AddRangeAsync(tablesToAdd);
                await context.SaveChangesAsync();
            }
        }

        await SeedInventoryAndSupplierAsync(context, tenant.Id, branches);
        await SeedCatalogAndRecipesAsync(context, tenant.Id, branches);

        if (!await context.Customers.IgnoreQueryFilters().AnyAsync(c => c.TenantId == tenant.Id))
        {
            await context.Customers.AddAsync(new Customer
            {
                TenantId = tenant.Id,
                IdentificationType = "RUC",
                IdentificationNumber = "1790016919001",
                FullName = "Corporación Favorita C.A.",
                Phone = "0991234567",
                Email = "facturacion@favorita.com",
                DefaultAddressStreet = "Av. General Enríquez y Vía Cotogchoa",
                DefaultAddressReference = "Edificio Corporativo Piso 3",
                DefaultLocationPoint = GeometryFactory.CreatePoint(new Coordinate(-78.4850, -0.1790)),
                TotalOrdersCount = 0,
                CreatedAt = DateTime.UtcNow
            });
            await context.SaveChangesAsync();
        }
    }

    private static async Task SeedOperationalUsersAsync(
        AppDbContext context,
        Guid tenantId,
        int primaryBranchId,
        string emailDomain,
        bool includeKitchenStaff = false)
    {
        var staffSpecs = new List<(string Email, string Name, string Phone, int RoleId, bool BranchScoped)>
        {
            (Email: $"esmeralda@{emailDomain}", Name: "Esmeralda - Administradora", Phone: "0987654321", RoleId: Role.TenantAdmin, BranchScoped: false),
            (Email: $"cajero@{emailDomain}", Name: "Cajero Principal", Phone: "0987654323", RoleId: Role.Cashier, BranchScoped: true),
            (Email: $"repartidor@{emailDomain}", Name: "Carlos Motorizado #1", Phone: "0987654325", RoleId: Role.Driver, BranchScoped: true)
        };

        if (includeKitchenStaff)
        {
            staffSpecs.Add((Email: $"cocina@{emailDomain}", Name: "Maestro Hornero KDS", Phone: "0987654324", RoleId: Role.KitchenStaff, BranchScoped: true));
        }
        else
        {
            var obsoleteKitchenUser = await context.Users.IgnoreQueryFilters()
                .FirstOrDefaultAsync(u => u.Email == $"cocina@{emailDomain}" && u.TenantId == tenantId);
            if (obsoleteKitchenUser != null)
            {
                var userRoles = await context.UserRoles.Where(ur => ur.UserId == obsoleteKitchenUser.Id).ToListAsync();
                context.UserRoles.RemoveRange(userRoles);
                context.Users.Remove(obsoleteKitchenUser);
                await context.SaveChangesAsync();
            }
        }

        foreach (var spec in staffSpecs)
        {
            var user = await context.Users.IgnoreQueryFilters()
                .FirstOrDefaultAsync(u => u.Email == spec.Email && u.TenantId == tenantId);

            if (user == null)
            {
                user = new User
                {
                    TenantId = tenantId,
                    Email = spec.Email,
                    FullName = spec.Name,
                    Phone = spec.Phone,
                    PasswordHash = DefaultDevPasswordHash,
                    IsActive = true,
                    CreatedAt = DateTime.UtcNow
                };

                await context.Users.AddAsync(user);
                await context.SaveChangesAsync();

                await context.UserRoles.AddAsync(new UserRole
                {
                    UserId = user.Id,
                    RoleId = spec.RoleId,
                    BranchId = spec.BranchScoped ? primaryBranchId : null
                });
                await context.SaveChangesAsync();

                if (spec.RoleId == Role.Driver)
                {
                    await context.Drivers.AddAsync(new Driver
                    {
                        TenantId = tenantId,
                        UserId = user.Id,
                        VehicleType = "MOTO",
                        LicensePlate = "PBA-4521",
                        IsAvailable = true,
                        CurrentLocation = GeometryFactory.CreatePoint(new Coordinate(-78.4845, -0.1782))
                    });
                    await context.SaveChangesAsync();
                }
            }
        }
    }
}
