//! Sample vault for App Store / Play Store review builds (`--features review-demo`,
//! docs/plans/phase-3-mobile.md section 8 question 7). Never compiled into normal releases.

#[cfg(not(feature = "review-demo"))]
use crate::CommandError;
use crate::{AppState, CommandResult};
#[cfg(feature = "review-demo")]
use glaze_vault_core::{Error, Kind, Vault};
#[cfg(feature = "review-demo")]
use serde_json::json;
#[cfg(feature = "review-demo")]
use std::path::Path;
use tauri::State;

/// Whether this build includes the review-only sample vault.
pub(crate) const AVAILABLE: bool = cfg!(feature = "review-demo");

#[cfg(feature = "review-demo")]
pub(crate) const PASSWORD: &str = "glaze demo";

/// Creates a local one-person sample vault with glaze recipes, a clay body, a custom material,
/// a mix log entry, and a firing with test-bar readings. Refuses if a vault already exists.
#[cfg(feature = "review-demo")]
pub(crate) fn create_demo_vault(dir: &Path) -> Result<Vault, Error> {
    if Vault::exists(dir) {
        return Err(Error::VaultExists);
    }
    let (mut vault, _) = Vault::create(dir, PASSWORD)?;
    let collection = vault.collections().first().map(|c| c.id).ok_or(Error::NotFound)?;

    let clear = vault.save_in(
        Kind::Recipe,
        collection,
        &json!({
            "name": "Cone 6 Clear Gloss",
            "type": "glaze",
            "cone": "6",
            "atmosphere": "oxidation",
            "surface": "glossy",
            "transparency": "transparent",
            "tags": ["clear", "liner", "sample"],
            "lines": [
                { "material": "Ferro Frit 3124", "amount": "32" },
                { "material": "Nepheline Syenite A270", "amount": "24" },
                { "material": "EPK Kaolin", "amount": "14" },
                { "material": "Whiting", "amount": "8" },
                { "material": "Silica", "amount": "22" }
            ],
            "notes": "Sample liner glaze for cone 6 oxidation."
        }),
    )?;

    vault.save_in(
        Kind::Recipe,
        collection,
        &json!({
            "name": "Cone 6 Shino",
            "type": "glaze",
            "cone": "6",
            "atmosphere": "oxidation",
            "surface": "satin",
            "transparency": "semi-opaque",
            "color": "Warm amber",
            "tags": ["shino", "sample"],
            "lines": [
                { "material": "Nepheline Syenite A270", "amount": "58" },
                { "material": "EPK Kaolin", "amount": "24" },
                { "material": "G-200 EU Feldspar", "amount": "12" },
                { "material": "Silica", "amount": "6" }
            ],
            "notes": "Sample warm satin shino."
        }),
    )?;

    let porcelain = vault.save_in(
        Kind::Recipe,
        collection,
        &json!({
            "name": "Cone 6 Porcelain Body",
            "type": "clay body",
            "cone": "6",
            "atmosphere": "oxidation",
            "bodyClass": "porcelain",
            "forming": "throwing",
            "absorptionMin": "0",
            "absorptionMax": "1.5",
            "shrinkageMin": "11",
            "shrinkageMax": "14",
            "water": "24",
            "waterBasis": "dry",
            "tags": ["porcelain", "sample"],
            "lines": [
                { "material": "Grolleg China Clay", "amount": "50" },
                { "material": "Nepheline Syenite A270", "amount": "25" },
                { "material": "Silica", "amount": "25" }
            ],
            "notes": "Sample cone 6 translucent porcelain."
        }),
    )?;

    vault.save_in(
        Kind::Material,
        collection,
        &json!({
            "name": "Studio Grolleg Lot 2026",
            "category": "material",
            "basis": "analysis",
            "class": "kaolin",
            "oxides": [
                { "oxide": "SiO2", "percent": "48.0" },
                { "oxide": "Al2O3", "percent": "37.0" },
                { "oxide": "Fe2O3", "percent": "0.6" },
                { "oxide": "K2O", "percent": "1.8" }
            ],
            "loi": "12.2",
            "sheet": {
                "cone": "6",
                "dryingShrinkage": "4.2",
                "waterOfPlasticity": "34",
                "density": "2.60"
            },
            "notes": "Sample supplier lot analysis."
        }),
    )?;

    vault.save_in(
        Kind::Mix,
        collection,
        &json!({
            "sheet": null,
            "sheetNumber": null,
            "recipe": clear.record_id,
            "recipeNumber": clear.number,
            "name": "Cone 6 Clear Gloss",
            "mixedOn": "2026-10-15",
            "size": "2000",
            "unit": "g",
            "water": "1500",
            "notes": "Sample 2 kg test bucket; SG 1.46."
        }),
    )?;

    vault.save_in(
        Kind::Firing,
        collection,
        &json!({
            "recipe": porcelain.record_id,
            "recipeNumber": porcelain.number,
            "recipeName": "Cone 6 Porcelain Body",
            "firedOn": "2026-10-18",
            "cone": "6",
            "atmosphere": "oxidation",
            "kiln": "Studio Electric",
            "bar": {
                "mark": "100",
                "dry": "94.5",
                "fired": "87.0",
                "firedWeight": "48.2",
                "soakedWeight": "48.6",
                "suspendedWeight": "28.9"
            },
            "notes": "Sample test bar: vitrified, clean white surface.",
            "photos": []
        }),
    )?;

    Ok(vault)
}

#[tauri::command(async)]
pub(crate) fn open_demo_vault(state: State<AppState>) -> CommandResult<()> {
    #[cfg(feature = "review-demo")]
    {
        let vault = create_demo_vault(&state.dir)?;
        crate::phone::prepare(&state.dir);
        *state.vault.lock().unwrap() = Some(vault);
        Ok(())
    }
    #[cfg(not(feature = "review-demo"))]
    {
        let _ = state;
        Err(CommandError::new(
            "not-available",
            "Demo mode is only in review builds.",
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(feature = "review-demo")]
    #[test]
    fn demo_vault_seeds_all_sample_records_and_refuses_overwrite() {
        let dir = tempfile::tempdir().unwrap();
        let vault = create_demo_vault(dir.path()).unwrap();
        assert_eq!(vault.heads(Kind::Recipe).unwrap().len(), 3);
        assert_eq!(vault.heads(Kind::Material).unwrap().len(), 1);
        assert_eq!(vault.heads(Kind::Mix).unwrap().len(), 1);
        assert_eq!(vault.heads(Kind::Firing).unwrap().len(), 1);
        assert!(matches!(create_demo_vault(dir.path()), Err(Error::VaultExists)));
    }

    #[cfg(not(feature = "review-demo"))]
    #[test]
    fn demo_mode_is_disabled_by_default() {
        const {
            assert!(!AVAILABLE);
        }
    }
}
