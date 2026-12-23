// A player's name is two picks from these lists, so nobody types text that others see.
// A saved name is the two places in the lists: new words go at the end only.
export const NAME_A = ["HAPPY", "SLEEPY", "BRAVE", "LAZY", "FANCY", "SUNNY", "CHILL", "MIGHTY", "SNEAKY", "JOLLY", "FLUFFY", "TURBO", "COSMIC", "ROYAL", "SPICY", "DISCO",
  "GROOVY", "CHEEKY", "DIZZY", "FUNKY", "GIANT", "TINY", "WILD", "SWEET", "LUCKY", "NOBLE", "RUSTY", "SALTY", "HUNGRY", "DREAMY", "BOUNCY", "ELECTRIC"];
export const NAME_B = ["CAPY", "BARA", "ORANGE", "DANCER", "HERO", "NINJA", "PANCAKE", "DJ", "SWIMMER", "NAPPER", "BOSS", "FRIEND", "PIXEL", "PARTY", "RAVER", "BUDDY",
  "WIZARD", "PIRATE", "KNIGHT", "LEGEND", "NOODLE", "MANGO", "ROCKET", "CAPTAIN", "MUFFIN", "GHOST", "TIGER", "COWBOY", "SAILOR", "CHAMP", "BOOGIE", "POTATO"];
export const nameOf = (n) => NAME_A[n[0]] + " " + NAME_B[n[1]];
// A name that came as text (a Telegram first name, or the name= the Capybara Social page puts in the game's address):
// letters, digits and a few signs, in capitals, 14 at most. Empty when nothing is left.
export const cleanName = (t) => Array.from(String(t ?? "").normalize("NFKC").replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim()).slice(0, 14).join("").trim().toUpperCase();
