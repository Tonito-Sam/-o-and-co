export type UnionStationMenuChoice = {
  id: string;
  label: string;
};

export type UnionStationMenuGroup = {
  id: string;
  label: string;
  choices: UnionStationMenuChoice[];
  maxSelections?: number;
};

export type UnionStationMenuDocument = {
  id: string;
  title: string;
  href: string;
  groups: UnionStationMenuGroup[];
};

export const unionStationMenuDocuments: UnionStationMenuDocument[] = [
  {
    id: "canapes",
    title: "Canapés & Mini Bowls",
    href: "/menus/union-station-canapes.pdf",
    groups: [
      {
        id: "canapes-snacks",
        label: "Snack arrival — choose up to 5",
        maxSelections: 5,
        choices: [
          { id: "canapes-beef-sliders", label: "Mini beef sliders with cheddar and caramelized onions" },
          { id: "canapes-chicken-wings", label: "Sticky chicken wings / chicken bites" },
          { id: "canapes-fish-bites", label: "Mini cream cheese fish bites with sweet chilli mayo" },
          { id: "canapes-bruschetta", label: "Tomato bruschetta with pesto and feta" },
          { id: "canapes-halloumi", label: "Halloumi skewer with chilli jalapeño aioli drizzle" },
          { id: "canapes-spring-rolls", label: "Vegetable spring rolls" },
          { id: "canapes-chicken-wraps", label: "Mini chicken mayo wraps" },
          { id: "canapes-bunny-chow", label: "Mini bunny chow (chicken, beef, or veggie)" },
          { id: "canapes-shrimp-cocktail", label: "Shrimp cocktail (poached prawn in cocktail shooters)" },
        ],
      },
      {
        id: "canapes-mini-bowls",
        label: "Main meal: Mini Bowls — choose up to 2",
        maxSelections: 2,
        choices: [
          { id: "canapes-beef-fillet", label: "Beef fillet steak with jus on mushroom-infused risotto rice" },
          { id: "canapes-chicken-lollipop", label: "Chicken lollipop with potato butter curry and crisp poppadum" },
          { id: "canapes-alfredo-pasta", label: "Italian pasta Alfredo with creamy mushrooms and pulled chicken" },
          { id: "canapes-mediterranean-bowl", label: "Mediterranean bowl with couscous, lamb strips, olives, tomato, and tzatziki" },
        ],
      },
      {
        id: "canapes-desserts",
        label: "Desserts — choose up to 2",
        maxSelections: 2,
        choices: [
          { id: "canapes-brownies", label: "Mini chocolate brownies" },
          { id: "canapes-eclairs", label: "Custard éclairs" },
          { id: "canapes-milk-tarts", label: "Milk tarts" },
          { id: "canapes-lemon-tartlets", label: "Lemon meringue tartlets" },
          { id: "canapes-malva-pudding", label: "Malva pudding with custard" },
        ],
      },
    ],
  },
  {
    id: "smoked-meat",
    title: "Smoked Meat Menu",
    href: "/menus/union-station-smoked-meat.pdf",
    groups: [
      {
        id: "smoked-snacks",
        label: "Snack arrival",
        choices: [
          { id: "smoked-bunny-chow", label: "Mini bunny chows (beef, veggie, or chicken)" },
          { id: "smoked-fish-bites", label: "Fish bites with sweet chilli spicy drizzle" },
          { id: "smoked-beef-sliders", label: "Mini beef sliders" },
          { id: "smoked-chicken-tenders", label: "Delicious chicken tenders in cones" },
          { id: "smoked-skewers", label: "Beef and chicken skewers" },
        ],
      },
      {
        id: "smoked-mains",
        label: "Main meal — choose up to 3",
        maxSelections: 3,
        choices: [
          { id: "smoked-chicken", label: "Delicious smoked chicken pieces" },
          { id: "smoked-lamb", label: "Eight-hour smoked lamb shoulder" },
          { id: "smoked-beef-ribs", label: "Nine-hour smoked beef ribs" },
          { id: "smoked-brisket", label: "Tender beef brisket" },
          { id: "smoked-pork-belly", label: "Orange-infused pork belly" },
          { id: "smoked-pork-ribs", label: "Falling-off-the-bone pork ribs" },
        ],
      },
      {
        id: "smoked-sides",
        label: "Sides — choose up to 3",
        maxSelections: 3,
        choices: [
          { id: "smoked-samp", label: "Rosemary-infused creamy samp" },
          { id: "smoked-caesar-salad", label: "Caesar salad" },
          { id: "smoked-sweetcorn", label: "Roasted sweetcorn" },
          { id: "smoked-garlic-bread", label: "Toasted garlic bread" },
          { id: "smoked-roast-potatoes", label: "Roasted potatoes" },
          { id: "smoked-pap-gravy", label: "Pap and gravy" },
          { id: "smoked-coleslaw", label: "Coleslaw" },
          { id: "smoked-greek-salad", label: "Greek salad" },
          { id: "smoked-beetroot-feta", label: "Beetroot and feta salad" },
        ],
      },
      {
        id: "smoked-desserts",
        label: "Desserts — choose up to 1",
        maxSelections: 1,
        choices: [
          { id: "smoked-ice-cream", label: "Ice cream" },
          { id: "smoked-malva-pudding", label: "Malva pudding with custard" },
        ],
      },
    ],
  },
  {
    id: "bar",
    title: "Bar List",
    href: "/menus/union-station-bar-list.pdf",
    groups: [
      {
        id: "bar-spirits-bottle",
        label: "Spirits — per bottle",
        choices: [
          { id: "bar-jameson-select-bottle", label: "Jameson Select" },
          { id: "bar-hennessy-vs-bottle", label: "Hennessy VS" },
          { id: "bar-hennessy-vsop-bottle", label: "Hennessy VSOP" },
          { id: "bar-martell-vs-bottle", label: "Martell VS" },
        ],
      },
      {
        id: "bar-spirits-tot",
        label: "Spirits — per tot",
        choices: [
          { id: "bar-jameson-original", label: "Jameson Original" },
          { id: "bar-jameson-select", label: "Jameson Select" },
          { id: "bar-johnnie-walker-black", label: "Johnnie Walker Black" },
          { id: "bar-hennessy-vs", label: "Hennessy VS" },
          { id: "bar-hennessy-vsop", label: "Hennessy VSOP" },
          { id: "bar-martell-vs", label: "Martell VS" },
          { id: "bar-klipdrift-premium", label: "Klipdrift Premium" },
          { id: "bar-absolutely-vodka", label: "Absolut Vodka" },
          { id: "bar-smirnoff-vodka", label: "Smirnoff Vodka" },
          { id: "bar-inverroche-gin", label: "Inverroche Gin" },
          { id: "bar-tanqueray-gin", label: "Tanqueray Gin" },
          { id: "bar-hendricks-gin", label: "Hendrick's Gin" },
          { id: "bar-gordons-gin", label: "Gordon's Gin" },
          { id: "bar-bacardi-rum", label: "Bacardi Carta Rum" },
          { id: "bar-malibu", label: "Malibu" },
          { id: "bar-disaronno", label: "Disaronno" },
          { id: "bar-amarula", label: "Amarula" },
          { id: "bar-jagermeister", label: "Jägermeister" },
          { id: "bar-don-julio-repos", label: "Don Julio Reposado" },
          { id: "bar-kahlua", label: "Kahlúa" },
          { id: "bar-omega-reposado", label: "Omega Reposado" },
          { id: "bar-jose-cuervo-gold", label: "Jose Cuervo Gold" },
          { id: "bar-jose-cuervo-silver", label: "Jose Cuervo Silver" },
          { id: "bar-cointreau", label: "Cointreau" },
        ],
      },
      {
        id: "bar-beers",
        label: "Beers",
        choices: [
          { id: "bar-castle-lite", label: "Castle Lite" },
          { id: "bar-corona", label: "Corona" },
          { id: "bar-corona-zero", label: "Corona Cero" },
          { id: "bar-windhoek-lager", label: "Windhoek Lager" },
          { id: "bar-heineken", label: "Heineken" },
          { id: "bar-heineken-non-alcoholic", label: "Heineken non-alcoholic" },
          { id: "bar-devils-peak-lager", label: "Devils Peak Lager" },
          { id: "bar-devils-peak-non-alcoholic", label: "Devils Peak non-alcoholic" },
        ],
      },
      {
        id: "bar-ciders",
        label: "Ciders and ready-to-drink",
        choices: [
          { id: "bar-savanna-dry", label: "Savanna Dry" },
          { id: "bar-savanna-lite", label: "Savanna Lite" },
          { id: "bar-flying-fish-lemon", label: "Flying Fish Lemon" },
          { id: "bar-brutal-fruit-apple", label: "Brutal Fruit R/Apple" },
          { id: "bar-bernini-classic", label: "Bernini Classic" },
          { id: "bar-belgravia-gt", label: "Belgravia G/Tonic" },
          { id: "bar-bernini-mimosa", label: "Bernini Mimosa" },
        ],
      },
      {
        id: "bar-soft-drinks",
        label: "Soft drinks",
        choices: [
          { id: "bar-coke", label: "Coke 300ml" },
          { id: "bar-coke-zero", label: "Coke no Sugar 300ml" },
          { id: "bar-sprite", label: "Sprite 300ml" },
          { id: "bar-fanta-orange", label: "Fanta Orange 300ml" },
          { id: "bar-orange-fruit", label: "Orange L/fruit 300ml" },
          { id: "bar-cranberry-fruit", label: "Cranberry L/fruit 300ml" },
          { id: "bar-apple-fruit", label: "Apple L/fruit 300ml" },
          { id: "bar-berry-fruit", label: "Berry B L/fruit 300ml" },
          { id: "bar-valpre-still", label: "Valpre Still 500ml" },
          { id: "bar-valpre-sparkling", label: "Valpre Sparkling 500ml" },
          { id: "bar-red-bull", label: "Red Bull 250ml" },
          { id: "bar-appletizer", label: "Appletizer 300ml" },
          { id: "bar-grapetizer", label: "Grapetizer Red" },
        ],
      },
      {
        id: "bar-mixers",
        label: "Mixers",
        choices: [
          { id: "bar-tonic-water", label: "Tonic Water 200ml" },
          { id: "bar-soda-water", label: "Soda Water 200ml" },
          { id: "bar-ginger-ale", label: "Ginger Ale 200ml" },
          { id: "bar-lemonade", label: "Lemonade 200ml" },
          { id: "bar-floral-pink-tonic", label: "Floral Pink Tonic 200ml" },
        ],
      },
      {
        id: "bar-cordials",
        label: "Cordials",
        choices: [
          { id: "bar-roses-lime", label: "Roses Lime 750ml" },
          { id: "bar-passion-fruit", label: "Passion Fruit 750ml" },
          { id: "bar-kola-tonic", label: "Kola Tonic 750ml" },
          { id: "bar-watermelon", label: "Watermelon 750ml" },
        ],
      },
      {
        id: "bar-wines-red",
        label: "Wines — red",
        choices: [
          { id: "bar-wildekrans-cape-blend", label: "Wildekrans Cape Blend" },
          { id: "bar-kanop-kadett-red", label: "Kanop Kadett Red Blend" },
          { id: "bar-spier-merlot", label: "Spier Merlot" },
          { id: "bar-beyerskloof-pinotage", label: "Beyerskloof Pinotage" },
          { id: "bar-spier-cab-sauv", label: "Spier Cab Sauv" },
          { id: "bar-durban-ville-merlot", label: "Durban Ville Merlot" },
        ],
      },
      {
        id: "bar-wines-white",
        label: "Wines — white",
        choices: [
          { id: "bar-haute-cabri", label: "Haute Cabri Chardonnay / Pinot" },
          { id: "bar-fat-bastard-white", label: "Fat Bastard White" },
          { id: "bar-simonsig-chenin-blanc", label: "Simonsig Chenin Blanc" },
          { id: "bar-spier-sauvignon-blanc", label: "Spier Sauvignon Blanc" },
          { id: "bar-durban-ville-sauvignon-blanc", label: "Durban Ville Sauvignon Blanc" },
          { id: "bar-durban-ville-chardonnay", label: "Durban Ville Chardonnay" },
        ],
      },
      {
        id: "bar-mcc",
        label: "MCC",
        choices: [
          { id: "bar-krone-borealis", label: "Krone Borealis" },
          { id: "bar-kleine-zalze-brut", label: "Kleine Zalze Brut MCC" },
        ],
      },
    ],
  },
];

export function formatUnionStationMenuRequirements(
  selectedItemIds: string[],
  dietaryRequirements: string[],
  dietaryNotes: string,
  menuServed: boolean,
) {
  const selectedIds = new Set(selectedItemIds);
  const menuSelections = unionStationMenuDocuments.flatMap((document) =>
    document.groups.flatMap((group) => {
      const selectedItems = group.choices
        .filter((choice) => selectedIds.has(choice.id))
        .map((choice) => choice.label);
      return selectedItems.length ? [`${document.title} — ${group.label}: ${selectedItems.join(", ")}`] : [];
    }),
  );
  const dietary = [...dietaryRequirements, dietaryNotes.trim()].filter(Boolean);

  return [
    `Menu service: ${menuServed ? "requested" : "not requested"}`,
    ...menuSelections,
    ...(dietary.length ? [`Dietary requirements: ${dietary.join(", ")}`] : []),
  ].join("\n");
}
