export const ketVoiceLessons = {
  A1: {
    unit: '4', title: 'In the City · 城市生活',
    steps: [
      { prompt: 'Is there a library near your school?', pattern: 'Yes, there is a library near my school. / No, there isn’t.', accepts: /\b(yes|no|there is|there isn.t)\b/i, feedback: 'Good. Use “there is” when you talk about one place.' },
      { prompt: 'Where is the library? It is beside the park. Can you say that in your own words?', pattern: 'The library is next to the park.', accepts: /\b(next to|beside|by)\b/i, feedback: 'Good. “Next to” and “beside” tell us where the library is.' },
    ],
    reviewSteps: [
      { prompt: 'Is there a café near the park?', pattern: 'Yes, there is a café. / No, there isn’t.', accepts: /\b(yes|no|there is|there isn.t)\b/i, feedback: 'Good. Use “there is” for one café.' },
      { prompt: 'The café is beside the station. Where is it?', pattern: 'It is next to the station.', accepts: /\b(next to|beside|by)\b/i, feedback: 'Good. “Next to” describes its position.' },
    ],
  },
  A2: {
    unit: '2', title: 'Money and How to Spend It · 金钱与消费',
    steps: [
      { prompt: 'What are you looking for today?', pattern: 'I’m looking for a jacket.', accepts: /\b(looking for|want|need|jacket|shoes|shirt)\b/i, feedback: 'Good. “I’m looking for” is a useful phrase when you ask for help in a shop.' },
      { prompt: 'You usually shop online, but you are in a shop now. Can you tell me what you usually do and what you are doing now?', pattern: 'I usually shop online, but I’m trying on a jacket now.', accepts: /\busually\b.*\b\w+ing\b/i, feedback: 'Good. “Usually” describes a habit. The -ing form describes what is happening now.' },
    ],
    reviewSteps: [
      { prompt: 'You are in a shoe shop. What are you looking for?', pattern: 'I’m looking for shoes.', accepts: /\b(looking for|want|need|shoes)\b/i, feedback: 'Good. You can say “I’m looking for shoes.”' },
      { prompt: 'You usually walk to school. What are you doing now?', pattern: 'I usually walk, but I’m riding a bike now.', accepts: /\busually\b.*\b\w+ing\b/i, feedback: 'Good. Use the -ing form for an action happening now.' },
    ],
  },
} as const
