import type { CatalogRelease } from "./index";

/**
 * Starter release catalog.
 *
 * Casting-level rows (year/series null) prefill the correct printed name,
 * make and category. Release-level rows carry full details — the starter
 * set only includes releases that have been verified; regenerate a full
 * catalog with `node scripts/build-catalog.mjs` (see README), which pulls
 * release tables from the Hot Wheels Wiki (hotwheels.fandom.com, content
 * CC-BY-SA) via its MediaWiki API.
 */

const c = (
  name: string,
  make: string | null,
  category: string | null,
  extra: Partial<CatalogRelease> = {},
): CatalogRelease => ({
  name,
  make,
  category,
  year: null,
  series: null,
  series_number: null,
  mainline_number: null,
  collector_number: null,
  colour: null,
  premium: false,
  image_url: null,
  source: "starter",
  ...extra,
});

export const CATALOG: CatalogRelease[] = [
  // --- verified releases ---------------------------------------------------
  c("Nissan Silvia (S13)", "Nissan", "JDM", {
    year: 2020,
    series: "HW Speed Graphics",
    series_number: "7/10",
    mainline_number: "111/250",
    colour: "Grey",
    source: "verified",
  }),

  // --- Nissan / Datsun -----------------------------------------------------
  c("Nissan Skyline GT-R (BNR32)", "Nissan", "JDM"),
  c("Nissan Skyline GT-R (R33)", "Nissan", "JDM"),
  c("Nissan Skyline GT-R (BNR34)", "Nissan", "JDM"),
  c("Nissan Skyline 2000 GT-R (Hakosuka)", "Nissan", "JDM"),
  c("Nissan Skyline H/T 2000GT-X", "Nissan", "JDM"),
  c("Nissan Silvia (S14)", "Nissan", "JDM"),
  c("Nissan Silvia (S15)", "Nissan", "JDM"),
  c("Nissan 180SX Type X", "Nissan", "JDM"),
  c("Nissan Fairlady Z", "Nissan", "JDM"),
  c("Nissan 300ZX Twin Turbo", "Nissan", "JDM"),
  c("Nissan 350Z", "Nissan", "JDM"),
  c("Nissan GT-R (R35)", "Nissan", "JDM"),
  c("Datsun 240Z", "Datsun", "JDM"),
  c("Datsun 510", "Datsun", "JDM"),
  c("Datsun Bluebird 510 Wagon", "Datsun", "JDM"),

  // --- Toyota --------------------------------------------------------------
  c("Toyota AE86 Sprinter Trueno", "Toyota", "JDM"),
  c("Toyota AE-86 Corolla", "Toyota", "JDM"),
  c("Toyota Supra", "Toyota", "JDM"),
  c("'20 Toyota GR Supra", "Toyota", "JDM"),
  c("Toyota 2000GT", "Toyota", "JDM"),
  c("'87 Toyota Pickup", "Toyota", "Truck"),
  c("Toyota Land Cruiser FJ40", "Toyota", "Off-Road"),

  // --- Honda / Acura -------------------------------------------------------
  c("'90 Honda Civic EF", "Honda", "JDM"),
  c("Honda Civic Type R", "Honda", "JDM"),
  c("Honda CR-X", "Honda", "JDM"),
  c("Honda S2000", "Honda", "JDM"),
  c("'85 Honda City Turbo II", "Honda", "JDM"),
  c("Acura NSX", "Acura", "JDM"),

  // --- Mazda ---------------------------------------------------------------
  c("'95 Mazda RX-7", "Mazda", "JDM"),
  c("Mazda RX-3", "Mazda", "JDM"),
  c("'91 Mazda MX-5 Miata", "Mazda", "JDM"),
  c("Mazda 787B", "Mazda", "Race"),
  c("Autozam AZ-1", "Mazda", "JDM"),

  // --- Mitsubishi / Subaru -------------------------------------------------
  c("Mitsubishi Lancer Evolution", "Mitsubishi", "JDM"),
  c("Subaru WRX STI", "Subaru", "JDM"),
  c("Subaru BRZ", "Subaru", "JDM"),
  c("'98 Subaru Impreza 22B STi-Version", "Subaru", "JDM"),
  c("Subaru Sambar", "Subaru", "JDM"),

  // --- Porsche -------------------------------------------------------------
  c("Porsche 911 GT3 RS", "Porsche", "Euro"),
  c("Porsche 911 GT3", "Porsche", "Euro"),
  c("'71 Porsche 911", "Porsche", "Euro"),
  c("Porsche 934 Turbo RSR", "Porsche", "Euro"),
  c("Porsche 356A Outlaw", "Porsche", "Euro"),
  c("Porsche 962", "Porsche", "Race"),

  // --- other Euro ----------------------------------------------------------
  c("Volkswagen Golf GTI", "Volkswagen", "Euro"),
  c("Volkswagen Golf MK7", "Volkswagen", "Euro"),
  c("Volkswagen T2 Pickup", "Volkswagen", "Euro"),
  c("Volkswagen Caddy", "Volkswagen", "Euro"),
  c("Volkswagen Beetle", "Volkswagen", "Euro"),
  c("BMW M1", "BMW", "Euro"),
  c("BMW M2", "BMW", "Euro"),
  c("'73 BMW 3.0 CSL Race Car", "BMW", "Euro"),
  c("Mercedes-AMG GT", "Mercedes-Benz", "Euro"),
  c("Mercedes-Benz 190E 2.5-16 Evolution II", "Mercedes-Benz", "Euro"),
  c("Mercedes-Benz Unimog 1300", "Mercedes-Benz", "Off-Road"),
  c("'84 Audi Sport Quattro", "Audi", "Euro"),
  c("Audi R8 Spyder", "Audi", "Euro"),
  c("Alfa Romeo Giulia Sprint GTA", "Alfa Romeo", "Euro"),
  c("Renault 5 Turbo", "Renault", "Euro"),
  c("Volvo 850 Estate", "Volvo", "Euro"),
  c("Land Rover Defender 90", "Land Rover", "Off-Road"),

  // --- exotics -------------------------------------------------------------
  c("Lamborghini Countach", "Lamborghini", "Exotic"),
  c("Lamborghini Aventador", "Lamborghini", "Exotic"),
  c("Lamborghini Huracán", "Lamborghini", "Exotic"),
  c("McLaren F1", "McLaren", "Exotic"),
  c("McLaren P1", "McLaren", "Exotic"),
  c("McLaren Senna", "McLaren", "Exotic"),
  c("'16 Bugatti Chiron", "Bugatti", "Exotic"),
  c("Koenigsegg Jesko", "Koenigsegg", "Exotic"),
  c("Aston Martin Vulcan", "Aston Martin", "Exotic"),
  c("'17 Ford GT", "Ford", "Exotic"),
  c("Ford GT-40", "Ford", "Race"),

  // --- American ------------------------------------------------------------
  c("'69 Dodge Charger", "Dodge", "Muscle"),
  c("'70 Dodge Charger R/T", "Dodge", "Muscle"),
  c("'68 Dodge Dart", "Dodge", "Muscle"),
  c("Dodge Challenger SRT Demon", "Dodge", "Muscle"),
  c("'70 Plymouth Barracuda", "Plymouth", "Muscle"),
  c("'67 Camaro", "Chevrolet", "Muscle"),
  c("'69 Camaro", "Chevrolet", "Muscle"),
  c("'55 Chevy Bel Air Gasser", "Chevrolet", "Muscle"),
  c("'69 Chevelle SS 396", "Chevrolet", "Muscle"),
  c("Ford Mustang GT", "Ford", "Muscle"),
  c("'20 Ford Mustang Shelby GT500", "Ford", "Muscle"),
  c("'69 Ford Mustang Boss 302", "Ford", "Muscle"),

  // --- HW Originals --------------------------------------------------------
  c("Twin Mill", null, "HW Originals"),
  c("Bone Shaker", null, "HW Originals"),
  c("Deora II", null, "HW Originals"),
  c("Rodger Dodger", null, "HW Originals"),
];
