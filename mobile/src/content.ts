// =====================================================================
//  Education content (demo text). General information only.
//  It never tells an owner how to treat their own pet. In the real app
//  your clinic's vets review this text before it is shown.
// =====================================================================
export type Species = 'Dog' | 'Cat' | 'Other';

export const EDU_DISCLAIMER = 'General information only. It is not advice for your pet. For anything about your pet, ask your vet.';

export const DIET = {
  Dog: {
    meals: 'Most adult dogs do well with 2 meals a day, at regular times.',
    tips: [
      'Choose a complete food that says it is suitable for your dog\'s life stage (puppy, adult, senior).',
      'Measure portions instead of guessing. The pack gives a starting guide.',
      'Change foods slowly over about a week to avoid upset tummies.',
      'Treats should be a small part of the day. Some owners count them as part of the meal.',
      'Fresh water should always be available.',
    ],
    avoid: ['Chocolate', 'Grapes and raisins', 'Onions and garlic', 'Xylitol (a sweetener in some gum and peanut butter)', 'Cooked bones', 'Alcohol'],
  },
  Cat: {
    meals: 'Many adult cats like 2 to 3 small meals a day, with fresh water close by.',
    tips: [
      'Cats need food made for cats. Dog food is not complete for them.',
      'Wet food can help cats get more water. Many owners mix wet and dry.',
      'Keep water bowls away from the food and litter box.',
      'Make changes to food slowly over a week or more.',
      'Watch portions. Indoor cats can put on weight quietly.',
    ],
    avoid: ['Onions and garlic', 'Chocolate', 'Grapes and raisins', 'Raw dough', 'Lilies (the plant is very dangerous to cats)', 'Alcohol'],
  },
  Other: {
    meals: 'Small pets have very different needs. Ask your vet for a feeding guide for your type of pet.',
    tips: ['Use food made for your type of pet.', 'Keep fresh water available.', 'Introduce new foods slowly.'],
    avoid: ['Human sweets and chocolate', 'Anything your vet has told you to avoid'],
  },
} as const;

export const BREED_NOTES: { match: string; note: string }[] = [
  { match: 'beagle', note: 'Beagles love food and often gain weight easily. Measuring portions and keeping treats small is a common tip.' },
  { match: 'labrador', note: 'Labradors are known for big appetites. Slow-feeder bowls and measured meals are popular with owners.' },
  { match: 'retriever', note: 'Retrievers are often keen eaters. Regular weight checks at the clinic help owners stay on track.' },
  { match: 'pug', note: 'Pugs can gain weight quickly, which can make breathing harder. Measured portions help.' },
  { match: 'shorthair', note: 'Many shorthair cats are happy with regular small meals. Weigh in at check-ups to keep an eye on steady weight.' },
  { match: 'persian', note: 'Flat-faced cats can find some food shapes easier to eat. Ask your vet about food that suits your cat.' },
];

export type Article = { id: string; category: 'Allergies' | 'Environment' | 'Care' | 'Safety'; species: Species[]; emoji: string; title: string; mins: number; points: string[] };
export const LIBRARY: Article[] = [
  { id: 'a1', category: 'Allergies', species: ['Dog', 'Cat', 'Other'], emoji: '🤧', title: 'What allergies can look like', mins: 2, points: ['Pets can react to foods, pollen, dust, fleas and some cleaning products.', 'Owners often notice itching, licking paws, red skin or sneezing.', 'Many things look alike, so only a vet can tell what is going on.', 'Write down when it happens and what changed. Add it as a Quick note for your vet.'] },
  { id: 'a2', category: 'Allergies', species: ['Dog', 'Cat'], emoji: '📝', title: 'Keeping an allergy diary', mins: 2, points: ['Note the date, what your pet ate and where they were.', 'Add a photo of the skin or ear in good light.', 'Bring the notes to the clinic. They help your vet more than memory.', 'Do not change food or give human medicines without asking your vet.'] },
  { id: 'e1', category: 'Environment', species: ['Dog', 'Cat', 'Other'], emoji: '🌡️', title: 'Hot weather and pets', mins: 3, points: ['Never leave a pet in a parked car, even for a minute.', 'Walk in the cooler parts of the day.', 'Offer shade and plenty of fresh water.', 'Hot pavement can hurt paws. Back of your hand test: if it is too hot for you, it is too hot for them.', 'Heavy panting, drooling or weakness need a call to the clinic.'] },
  { id: 'e2', category: 'Environment', species: ['Dog', 'Cat'], emoji: '🏠', title: 'A calm home for your pet', mins: 2, points: ['A quiet bed or corner helps pets feel safe.', 'Keep routines steady for meals, walks and play.', 'Loud noises like fireworks can scare pets. A quiet room with familiar things can help.', 'Cats like high places and hiding spots.'] },
  { id: 'c1', category: 'Care', species: ['Dog', 'Cat'], emoji: '🪥', title: 'Teeth and mouth care', mins: 3, points: ['Use toothpaste made for pets. Human toothpaste is not safe for them.', 'Start slowly. A taste of the paste first, then a finger, then a brush.', 'A few times a week is a good habit.', 'Bad breath, red gums or trouble chewing are worth a vet check.'] },
  { id: 'c2', category: 'Care', species: ['Dog', 'Cat'], emoji: '✂️', title: 'Nails, ears and coat', mins: 3, points: ['Check nails regularly. If you hear clicking on floors they may be long.', 'Look inside ears now and then. A gentle wipe of the outer ear is usually enough.', 'Brush your pet to remove loose hair and to notice lumps or sore spots early.', 'If you are unsure how to trim nails, ask the clinic to show you.'] },
  { id: 'c3', category: 'Care', species: ['Dog'], emoji: '🦮', title: 'Exercise and play', mins: 2, points: ['Most dogs need daily walks and time to sniff and play.', 'Puppies and older dogs need shorter, gentler sessions.', 'Mental games like hiding treats keep dogs busy too.'] },
  { id: 'c4', category: 'Care', species: ['Cat'], emoji: '🧶', title: 'Play and scratching for cats', mins: 2, points: ['Short play sessions a few times a day keep indoor cats active.', 'Offer a scratching post tall enough for a full stretch.', 'Rotate toys so they stay interesting.'] },
  { id: 's1', category: 'Safety', species: ['Dog', 'Cat', 'Other'], emoji: '⚠️', title: 'Common home hazards', mins: 3, points: ['Keep medicines, chocolate, cleaning products and batteries out of reach.', 'Some plants are poisonous to pets. Check before bringing plants home.', 'If your pet swallowed something unsafe, call the clinic straight away.', 'Keep the clinic number saved in your phone.'] },
  { id: 's2', category: 'Safety', species: ['Dog', 'Cat'], emoji: '🚗', title: 'Travelling safely', mins: 2, points: ['Use a carrier or a dog seat belt.', 'Take water and a familiar blanket.', 'Bring the vaccination card if you are staying away from home.'] },
];
