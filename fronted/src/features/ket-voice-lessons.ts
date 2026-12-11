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

// Original starter material aligned to the unit numbers in the KET outline.
const starterLessons = {
  A1: [
    ['Use “I’m from” before a country and “I’m” before a nationality.', 'Where are you from? Say you are from Canada.', "I'm from Canada.", 'What nationality are you? Say you are Canadian.', "I'm Canadian."],
    ['Use am with I, is with she, and are with they before a feeling.', 'How do you feel? Say you are happy.', "I'm happy.", 'How does she feel? Say she is tired.', "She's tired."],
    ['Use my before a family word. Add apostrophe s to show who something belongs to.', 'Introduce Tom as your brother.', 'Tom is my brother.', 'Say this is your sister’s bag.', "This is my sister's bag."],
    null,
    ['Put usually before the main verb to describe a habit.', 'Say you usually read after school.', 'I usually read after school.', 'Say she plays chess on Sundays.', 'She plays chess on Sundays.'],
    ['Use have got with I and has got with he or she to describe appearance.', 'Say your friend has got curly hair.', 'My friend has got curly hair.', 'Say you have got brown eyes.', "I've got brown eyes."],
    ['Use can plus the base form of a verb to talk about ability.', 'Can you swim? Say that you can.', 'I can swim.', 'Say your brother can play tennis.', 'My brother can play tennis.'],
    ['Use be plus an -ing verb for an action happening now. Use like plus an -ing verb for an activity you enjoy.', 'What are they doing now? Say they are dancing.', "They're dancing.", 'Say you enjoy singing using like.', 'I like singing.'],
    ['Use “Can I have” to make a polite request. Use mustn’t for something that is not allowed.', 'Ask for some ice cream politely, using “Can I have”.', 'Can I have some ice cream, please?', 'Say you must not run in the café.', "You mustn't run in the café."],
    ['Use were with we and they for past situations. Use weren’t to say where someone was not.', 'Say you and your friends were at the airport yesterday.', 'We were at the airport yesterday.', 'Say they were not on the plane.', "They weren't on the plane."],
    ['Use a past-tense verb to describe a finished event. The past of see is saw.', 'Say you saw a fox yesterday.', 'I saw a fox yesterday.', 'Say the birds flew away.', 'The birds flew away.'],
    ['Use than after a comparative. Use one or ones instead of repeating a noun.', 'Compare a train and a bus: say a train is faster.', 'A train is faster than a bus.', 'Choose the red bicycle using the word one.', 'I want the red one.'],
  ],
  A2: [
    ['Use the present simple for habits and like plus an -ing verb for hobbies.', 'What do you like doing? Say you like drawing.', 'I like drawing.', 'Say Ben plays football every Saturday.', 'Ben plays football every Saturday.'],
    null,
    ['Use a or an with one countable item, some in affirmative statements, and any in most questions and negatives.', 'Say you have an apple and some rice.', 'I have an apple and some rice.', 'Ask whether there is any milk.', 'Is there any milk?'],
    ['Use subject pronouns before verbs and object pronouns after verbs. Use whose to ask who owns something.', 'Replace “Anna” with an object pronoun: I often call Anna.', 'I often call her.', 'Ask who owns this coat using whose.', 'Whose coat is this?'],
    ['An -ed adjective can describe how someone feels; an -ing adjective can describe what causes the feeling.', 'Say the new house is very exciting.', 'The new house is very exciting.', 'Say you are very excited about the new house.', "I'm very excited about the new house."],
    ['Irregular past forms do not end in -ed: go becomes went, and meet becomes met.', 'Say you met your friend yesterday.', 'I met my friend yesterday.', 'Say you and your friend went to the park.', 'We went to the park.'],
    ['Have to expresses an obligation. Don’t have to means an action is optional.', 'Say you have to wash the dishes.', 'I have to wash the dishes.', 'Say charging the tablet tonight is optional using don’t have to.', "I don't have to charge the tablet tonight."],
    ['Use was or were plus -ing for the background action and the past simple for a shorter event.', 'Say you were running when it started to rain.', 'I was running when it started to rain.', 'Say they were playing when the whistle blew.', 'They were playing when the whistle blew.'],
    ['Use than to compare two things. Use the plus a superlative to identify the top one in a group.', 'Say this tower is taller than that tower.', 'This tower is taller than that tower.', 'Say this is the tallest tower in the city.', 'This is the tallest tower in the city.'],
    ['Use be going to plus the base form of a verb for a plan you have already made.', 'Say you are going to visit the museum on Saturday.', "I'm going to visit the museum on Saturday.", 'Ask if your friend is going to join you.', 'Are you going to join me?'],
    ['For a possible future result, use the present simple after if and will plus the base verb in the result.', 'Make a prediction: people will live longer.', 'People will live longer.', 'Say that if you exercise, you will feel better.', "If I exercise, I'll feel better."],
    ['Use when for an expected event and if for a possibility. Use the present simple after when or if.', 'Say you will call when you arrive.', "I'll call when I arrive.", 'Say you will take a taxi if it rains.', "I'll take a taxi if it rains."],
  ],
} as const

export function getKetVoiceLesson(level: keyof typeof ketVoiceLessons, unit: string | null, title: string) {
  const original = ketVoiceLessons[level]
  if (unit === null || unit === original.unit) return original
  const content = starterLessons[level][Number(unit) - 1]
  if (!content) return undefined
  const [rule, prompt, pattern, reviewPrompt, reviewPattern] = content
  const step = (question: string, model: string) => {
    const normalize = (value: string) => value.toLowerCase().replace(/[’']/g, '').replace(/[^a-z ]/g, ' ').trim().replace(/\s+/g, ' ')
    const expanded = model.replace(/I'm/g, 'I am').replace(/She's/g, 'She is').replace(/I've/g, 'I have')
      .replace(/They're/g, 'They are').replace(/weren't/g, 'were not').replace(/mustn't/g, 'must not')
      .replace(/don't/g, 'do not').replace(/I'll/g, 'I will')
    return { prompt: question, pattern: model, accepts: { test: (answer: string) =>
      [normalize(model), normalize(expanded)].includes(normalize(answer)) }, feedback: rule }
  }
  const first = step(prompt, pattern), second = step(reviewPrompt, reviewPattern)
  return { unit, title, steps: [first, second], reviewSteps: [second, first] }
}
