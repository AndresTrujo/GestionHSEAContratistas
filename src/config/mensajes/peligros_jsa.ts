import type { Locale } from "@/config/idiomas";

/**
 * Catálogo de peligros y riesgos del JSA en inglés (reverso del FO-0066). El texto en español sigue en
 * `config/jsa.ts`, que es la fuente del PDF y de la validación; aquí solo está su traducción para la pantalla.
 * Llaves: número de peligro y id de riesgo ("peligro.riesgo"), los mismos de `jsaHazards`.
 */
const hazardNamesEn: Record<number, string> = {
  1: "Extreme weather conditions",
  2: "Workstation design",
  3: "Electrical",
  4: "Pushing and pulling",
  5: "Confined spaces",
  6: "Heat stress",
  7: "Explosion",
  8: "Structural failure",
  9: "Fire",
  10: "Overhead cranes and other types of cranes",
  11: "Inadequate lighting",
  12: "High-frequency handling of light loads",
  13: "Laser",
  14: "Lifting and carrying",
  15: "Moving machinery",
  16: "Uncontrolled moving material (falling, rolling, projected)",
  17: "Hot metal",
  18: "Hazardous objects with sharp edges that could cause injury",
  19: "Falling objects",
  20: "Neighboring hazards",
  21: "Projection of parts/materials",
  22: "Ionizing radiation",
  23: "Non-ionizing and electromagnetic radiation",
  24: "Slips, trips and falls",
  25: "Noise",
  26: "Manual tasks and hand tools",
  27: "Work at heights",
  28: "Working alone",
  29: "In-plant vehicles (cars, trucks, trailers, other vehicles)",
  30: "Off-site vehicles (cars, trucks, trailers, other vehicles)",
  31: "Whole-body vibration",
  32: "Hand-arm vibration",
  33: "Video, monitor and screen",
  34: "Exposure to microorganisms",
  35: "Inhalation, ingestion or absorption of chemical substances",
  36: "Psychosocial agents",
  37: "Work-related stress",
  38: "Social factors",
};

const riskTextsEn: Record<string, string> = {
  "1.1": "Exposure to extreme temperatures",
  "2.1": "Poor access or inadequate space",
  "3.1": "Contact with direct or indirect electricity. It may be alternating or direct current.",
  "3.2": "Skin burns from electricity",
  "3.3": "Overload of electrically powered equipment or machinery",
  "3.4": "Generation of an electric arc",
  "4.1": "Losing balance when pushing or pulling a load",
  "4.2": "Pushing or pulling an object (hoppers, tool carts, etc.)",
  "5.1": "Lack of oxygen in the confined space.",
  "5.2": "Inhalation of a toxic substance in the confined space.",
  "5.3": "Fires caused by flammable substances in the confined space.",
  "6.1": "Sunstroke from being exposed to the sun for several hours.",
  "6.2": "Exhaustion, dizziness or fainting from strenuous physical activity in a hot environment, indoors or outdoors",
  "7.1": "Leaks of oxygen, hydrogen, CO or other gases can lead to an explosion.",
  "7.2": "Fuel stored in tanks that explodes on contact with any spark.",
  "8.1": "Collapse of structures and/or equipment due to poor installation or lack of maintenance",
  "9.1": "Fire in machinery, facilities and/or equipment.",
  "9.2": "Burns to personnel from contact with fire.",
  "10.1": "Load falling from a crane (magnetization problems, sling breakage or failure of any other component).",
  "10.2": "Crane components falling.",
  "11.1": "Trips and falls due to lack of lighting in the work area.",
  "11.2": "Eye problems from eye strain due to inadequate lighting",
  "12.1": "Pain and fatigue from high-frequency handling of light loads (repetitive work).",
  "13.1": "Laser cuts",
  "13.2": "Skin burns.",
  "14.1": "Injuries when lifting or carrying loads manually.",
  "14.2": "Crushing and/or entrapment when lifting or moving objects without mechanical assistance",
  "15.1": "Caught by a rotating or moving part of machinery or equipment.",
  "16.1": "Falling and/or rolling parts or objects from machinery, equipment and/or moving vehicles.",
  "17.1": "Burns caused by hot equipment and objects in contact with the skin",
  "18.1": "Cuts from pipe burrs, cutting saws, tools, etc.",
  "19.1": "Tools and objects that could fall from scaffolding, ladders or a structure",
  "20.1":
    "Effects from aircraft take-off/landing routes, nuclear plants, gas storage, chemical industry, railways, pipe transport ships, etc.",
  "21.1": "Parts projected due to a grinder disc breaking.",
  "21.2": "Projection of burrs or other materials",
  "22.1": "Exposure to radioactive sources when the shutter is open or when outside its shielding.",
  "23.1": "Ultraviolet radiation; welding equipment, sun lamps",
  "23.2": "Infrared radiation; electric arc furnaces, red-hot material, infrared lamps.",
  "24.1": "Tripping over and/or hitting loose objects in offices, floors, stairs, platforms, etc.",
  "24.2": "Slipping on greasy, wet or dirty surfaces, or holes.",
  "24.3": "Hitting protruding parts or poorly stacked/placed objects.",
  "25.1": "Exposure to sound above 85 decibels for more than 8 hours",
  "26.1": "Crushing with hand tools during an activity.",
  "26.2": "Blows or cuts caused by the hand, electric or pneumatic tool itself during the activity.",
  "27.1": "Falls from a platform, scaffolding, ladders or roofs and/or into an underground cavity (more than 1.8 m).",
  "28.1": "The worker may face an emergency in which they cannot be helped or supervised",
  "29.1": "Collisions between vehicles",
  "29.2": "Personnel being run over",
  "29.3": "Vehicle rollover.",
  "30.1": "Vehicle collisions outside the facilities",
  "30.2": "Being run over outside the plant on the way to work",
  "31.1": "Exposure to vibration outside the permitted range when operating cranes and heavy equipment (forklifts, backhoes).",
  "32.1":
    "Exposure to vibration outside the permitted range when using vibrating power tools (grinding, drilling, jackhammers, etc.).",
  "33.1": "Excessive brightness on monitors and/or screens causing eye problems",
  "34.1": "Insect and arachnid stings or bites (scorpions, spiders, bees, etc.)",
  "35.1":
    "Inhalation of hazardous substances such as dusts, fumes, mists, vapors or gases present or being generated in the workplace.",
  "36.1": "Verbal attacks, offensive language, humiliation, extortion, threats, violence and harassment",
  "37.1": "A work activity that demands excessive physical effort from the worker",
  "38.1": "Lack of work/life balance.",
};

/** Nombre del peligro en el idioma de la pantalla (español si falta la traducción). */
export function get_hazard_name(hazard: { number: number; name: string }, locale: Locale): string {
  return locale === "en" ? (hazardNamesEn[hazard.number] ?? hazard.name) : hazard.name;
}

/** Texto del riesgo en el idioma de la pantalla (español si falta la traducción). */
export function get_risk_text(risk: { id: string; text: string }, locale: Locale): string {
  return locale === "en" ? (riskTextsEn[risk.id] ?? risk.text) : risk.text;
}
