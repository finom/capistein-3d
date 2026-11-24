// A player's name is two picks from these lists, so nobody types text that others see.
export const NAME_A = ["HAPPY", "SLEEPY", "BRAVE", "LAZY", "FANCY", "SUNNY", "CHILL", "MIGHTY", "SNEAKY", "JOLLY", "FLUFFY", "TURBO", "COSMIC", "ROYAL", "SPICY", "DISCO"];
export const NAME_B = ["CAPY", "BARA", "ORANGE", "DANCER", "HERO", "NINJA", "PANCAKE", "DJ", "SWIMMER", "NAPPER", "BOSS", "FRIEND", "PIXEL", "PARTY", "RAVER", "BUDDY"];
export const nameOf = (n) => NAME_A[n[0]] + " " + NAME_B[n[1]];
