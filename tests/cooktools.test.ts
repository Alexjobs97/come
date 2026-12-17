import { describe, it, expect } from "vitest";
import { matchCommand, speechText } from "../src/lib/cookTools";

describe("comandi vocali", () => {
  it("riconosce le parole chiave", () => {
    expect(matchCommand("avanti")).toBe("avanti");
    expect(matchCommand("vai al prossimo passo")).toBe("avanti");
    expect(matchCommand("torna indietro")).toBe("indietro");
    expect(matchCommand("ripeti per favore")).toBe("ripeti");
    expect(matchCommand("avvia il timer")).toBe("timer");
    expect(matchCommand("basta")).toBe("stop");
    expect(matchCommand("che bel tempo")).toBeNull();
  });
});

describe("testo per la sintesi vocale", () => {
  it("espande unità e simboli", () => {
    expect(speechText("Cuocere a 180 °C per 20-25 min con 200 g di farina e sale q.b.")).toBe("Cuocere a 180 gradi per 20 o 25 minuti con 200 grammi di farina e sale quanto basta.");
    expect(speechText("Aggiungere ½ bicchiere d'acqua")).toBe("Aggiungere mezzo bicchiere d'acqua");
  });
});
