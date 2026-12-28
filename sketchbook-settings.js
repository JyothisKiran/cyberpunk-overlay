(() => {
  const defaultProfile = "Graphite";
  const effects = {
    paper: "Paper texture",
    roughness: "Pencil borders",
    marks: "Decorative marks",
    shading: "Graphite shading",
    headings: "Handwritten headings",
    images: "Image sketch",
  };
  const interactions = {
    trail: { label: "Pencil trail", controls: { intensity: ["Pressure", 0, 100, "%"] } },
    pencil: { label: "Pencil click", controls: { intensity: ["Pressure", 0, 100, "%"] } },
  };
  // The last two values control the optional trail and click effects.
  const profiles = {
    Clean: [24, 22, 10, 15, 35, 0, 0, 0],
    Graphite: [65, 56, 45, 55, 80, 0, 68, 65],
    Rough: [95, 92, 88, 85, 100, 85, 100, 95],
  };
  const previews = [
    ["paper", "paper", "Paper grain"],
    ["roughness", "roughness", "Pencil outline"],
    ["marks", "marks", "Margin marks"],
    ["shading", "shading", "Cross-hatching"],
    ["headings", "headings", "Headings"],
    ["images", "images", "Image sketch"],
    ["trail", "trail", "Pencil trail"],
    ["pencil", "pencil", "Pencil click"],
  ];

  function preset(profile) {
    const settings = profiles[profile];
    const channels = [...Object.keys(effects), ...Object.keys(interactions)];
    const values = channels.map((name, index) => [
      name,
      {
        enabled: settings[index] > 0,
        intensity: settings[index] || 65,
      },
    ]);
    const split = Object.keys(effects).length;
    return {
      profile,
      effects: Object.fromEntries(values.slice(0, split)),
      interactions: Object.fromEntries(values.slice(split)),
    };
  }

  function normalize(value) {
    const name = value?.profile;
    if (typeof name === "string" && Object.hasOwn(profiles, name)) return preset(name);
    const result = preset(defaultProfile);
    if (name !== "Custom") return result;
    result.profile = "Custom";
    for (const group of ["effects", "interactions"]) {
      for (const [key, setting] of Object.entries(result[group])) {
        const saved = value[group]?.[key];
        if (typeof saved?.enabled === "boolean") setting.enabled = saved.enabled;
        if (Number.isFinite(saved?.intensity))
          setting.intensity = Math.max(0, Math.min(100, Math.round(saved.intensity)));
      }
    }
    return result;
  }

  globalThis.sketchbookSettings = {
    defaultProfile,
    effects,
    interactions,
    profiles,
    previews,
    options: {},
    preset,
    normalize,
  };
})();
