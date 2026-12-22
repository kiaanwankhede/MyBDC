// The two high contrast Horizon themes offered in Settings > Appearance (the default theme is always bundled).
import { registerThemePropertiesLoader } from "@ui5/webcomponents-base/dist/asset-registries/Themes.js";
import tB from "@ui5/webcomponents-theming/dist/generated/assets/themes/sap_horizon_hcb/parameters-bundle.css.json";
import tW from "@ui5/webcomponents-theming/dist/generated/assets/themes/sap_horizon_hcw/parameters-bundle.css.json";
import mB from "@ui5/webcomponents/dist/generated/assets/themes/sap_horizon_hcb/parameters-bundle.css.json";
import mW from "@ui5/webcomponents/dist/generated/assets/themes/sap_horizon_hcw/parameters-bundle.css.json";
import fB from "@ui5/webcomponents-fiori/dist/generated/assets/themes/sap_horizon_hcb/parameters-bundle.css.json";
import fW from "@ui5/webcomponents-fiori/dist/generated/assets/themes/sap_horizon_hcw/parameters-bundle.css.json";
for (const [pkg, b, w, scope] of [["@ui5/webcomponents-theming", tB, tW, undefined], ["@ui5/webcomponents", mB, mW, "host"], ["@ui5/webcomponents-fiori", fB, fW, "host"]]) {
  registerThemePropertiesLoader(pkg, "sap_horizon_hcb", async () => b, scope);
  registerThemePropertiesLoader(pkg, "sap_horizon_hcw", async () => w, scope);
}
