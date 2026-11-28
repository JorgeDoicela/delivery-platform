using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Delivery.Core.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddDriverDispatchModeAndDirectDeliveryDispatch : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "AllowDirectCounterDeliveryDispatch",
                table: "TenantSettings",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "DriverDispatchMode",
                table: "TenantSettings",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<bool>(
                name: "AllowDirectCounterDeliveryDispatchOverride",
                table: "Branches",
                type: "boolean",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "DriverDispatchModeOverride",
                table: "Branches",
                type: "integer",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AllowDirectCounterDeliveryDispatch",
                table: "TenantSettings");

            migrationBuilder.DropColumn(
                name: "DriverDispatchMode",
                table: "TenantSettings");

            migrationBuilder.DropColumn(
                name: "AllowDirectCounterDeliveryDispatchOverride",
                table: "Branches");

            migrationBuilder.DropColumn(
                name: "DriverDispatchModeOverride",
                table: "Branches");
        }
    }
}
