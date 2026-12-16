// Short, deliberately factual reference notes. This pack is optional:
// unknown topics and custom styles still use the local model.
const notes={
  'blue sky':[
    'The daytime sky appears blue because air molecules scatter sunlight.',
    'Shorter visible wavelengths, including blue, scatter more strongly than longer wavelengths such as red.',
    'This process, called Rayleigh scattering, sends blue light toward observers from many directions.'
  ],
  pizza:[
    'Pizza is a baked flatbread topped with ingredients that can include sauce, cheese, vegetables, or meat.',
    'Its crust may be thin and crisp, soft and airy, or thick enough to support a substantial layer of toppings.',
    'Regional styles differ in their dough, baking methods, and combinations of ingredients.'
  ],
  pisa:[
    'Pisa is a city in Tuscany, Italy, known for the Leaning Tower of Pisa.',
    'The tower was built as a freestanding bell tower for the city’s cathedral.',
    'Its distinctive tilt developed because the ground beneath its foundation settled unevenly.'
  ],
  ocean:[
    'The ocean is a connected body of salt water that covers about 71 percent of Earth’s surface.',
    'Currents carry heat across the planet, helping to shape regional climates.',
    'Marine habitats range from sunlit coastal waters to deep environments where little or no sunlight reaches.'
  ],
  beach:[
    'A beach is a stretch of shore formed by deposits of sand, gravel, or other loose material.',
    'Waves and currents move these sediments, so a beach can change shape with storms and the seasons.',
    'Some beaches provide nesting sites and other habitat for coastal wildlife.'
  ],
  rain:[
    'Rain forms when water droplets in a cloud grow large enough to fall to the ground.',
    'It replenishes rivers, lakes, and groundwater and supplies moisture for plants.',
    'Its effects depend on the amount and intensity of precipitation, as well as the condition of the land below.'
  ],
  rainbow:[
    'A rainbow forms when sunlight enters water droplets, bends, reflects inside them, and bends again as it leaves.',
    'Different wavelengths bend by different amounts, separating white light into a visible range of colors.',
    'A primary rainbow is usually seen when the Sun is behind the observer and rain is ahead.'
  ],
  moon:[
    'The Moon is Earth’s natural satellite and is visible mainly because it reflects sunlight.',
    'Its phases arise from the changing positions of the Sun, Earth, and Moon.',
    'The Moon’s gravity helps drive ocean tides on Earth.'
  ],
  volcano:[
    'A volcano is an opening in Earth’s crust through which molten rock, gases, and other material can escape.',
    'Eruptions vary widely: some produce gradual lava flows, while others release ash and gas explosively.',
    'Over time, repeated eruptions can build mountains and create new land.'
  ],
  dinosaur:[
    'Dinosaurs were a diverse group of animals that first appeared during the Triassic Period.',
    'They occupied a wide range of habitats and included both plant eaters and predators.',
    'Most dinosaur lineages disappeared near the end of the Cretaceous Period, but one lineage survives today as birds.'
  ],
  photosynthesis:[
    'Photosynthesis is the process by which plants, algae, and some bacteria use light energy to produce sugars.',
    'In plants, chlorophyll captures light, and carbon dioxide and water are used to make carbohydrates.',
    'This process releases oxygen and supports many food webs.'
  ],
  penguin:[
    'Penguins are flightless birds whose wings function as flippers underwater.',
    'Their streamlined bodies allow them to swim efficiently while hunting fish, krill, or squid.',
    'Most species live in the Southern Hemisphere, and not all inhabit cold climates.'
  ],
  octopus:[
    'An octopus is a marine mollusk with eight arms and a soft body.',
    'Many species can change their skin color or texture to blend into their surroundings.',
    'Octopuses use their arms and suckers to explore their environment, handle prey, and move across the seafloor.'
  ],
  forest:[
    'A forest is an ecosystem in which trees are a major part of the landscape.',
    'Forests provide habitat, store carbon, and affect how water moves through soil and rivers.',
    'Their structure and species vary with climate, elevation, and local conditions.'
  ],
  robot:[
    'A robot is a machine designed to carry out tasks automatically or under human control.',
    'Some robots use sensors to detect their surroundings, while others repeat prescribed movements in fixed settings.',
    'Common applications include manufacturing, exploration, and assistance in medical procedures.'
  ],
  bicycle:[
    'A bicycle uses two wheels, a frame, handlebars, and pedals to allow a rider to travel under human power.',
    'The pedals usually transmit power to the rear wheel through a chain or another drivetrain.',
    'Bicycles are used for transportation, recreation, and sport.'
  ],
};
const aliases={dinosaurs:'dinosaur',volcanoes:'volcano',penguins:'penguin',octopuses:'octopus',robots:'robot'};

export function groundedParagraph(writing,formal) {
  if(!formal||writing?.format!=='paragraph'||writing?.length==='long')return null;
  const label=writing.topic?.toLowerCase().trim().replace(/^(?:the|a|an)\s+/,'');
  const key=Object.hasOwn(aliases,label)?aliases[label]:label;
  return key&&Object.hasOwn(notes,key)?notes[key].join(' '):null;
}

export function explanationIntent(prompt) {
  const t=prompt.trim().toLowerCase().replace(/\s+/g,' ').replace(/[?.!]+$/,'');
  const direct=/^(?:why (?:is|does) the sky (?:look |appear )?blue|what makes the sky (?:look |appear )?blue|explain why the sky (?:is|looks|appears) blue)$/;
  const draft=/^(?:write|right|wright|rite|draft)(?: me)? (?:a|one) (short |brief )?paragraph (?:about |explaining )why the sky (?:is|looks|appears) blue$/;
  if(direct.test(t)||draft.test(t))return {prompt:'Write a short paragraph explaining why the daytime sky looks blue.',topic:'blue sky',format:'paragraph'};
  return null;
}
