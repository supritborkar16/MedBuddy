// Text for Settings → Medicine information, Help and Legal. One place, so a reviewer can read and correct it all.

/** shortcut: no support inbox yet; feedback and reports go to the project's GitHub issues. Swap before release. */
export const CONTACT_URL = 'https://github.com/supritborkar16/MedBuddy/issues';
export const STORE_URL = 'https://play.google.com/store/apps/details?id=com.medbuddy.app';

export type Doc = {
  title: string;
  /** Legal text not yet checked by a lawyer shows a "Draft" note. */
  draft?: boolean;
  updated?: string;
  summary?: string[];
  sections: { h: string; p: string }[];
  /** A button under the text, to an app route. */
  action?: { label: string; route: string; testID: string };
};

export const DOCS = {
  terms: {
    title: 'Terms of use', draft: true, updated: '9 Dec 2026',
    summary: [
      'MedBuddy is a free, non-commercial tool to track your own medicines.',
      'It does not give medical advice. Your doctor or pharmacist does.',
      'You are responsible for what you enter and for checking it against your pack.',
    ],
    sections: [
      { h: '1. What MedBuddy is', p: 'MedBuddy helps you keep a list of your medicines, reminds you at the times you set, and keeps a timeline of the doses you log. It is offered free of charge, without ads, and is not sold.' },
      { h: '2. Not medical advice', p: 'Nothing in MedBuddy tells you to start, stop or change a medicine. Reminders, expiry dates, stock counts and batch alerts are there to support your own decisions. Before you change anything about a medicine, consult your doctor or pharmacist.' },
      { h: '3. Medicine information', p: 'Medicine names and compositions come from public and online sources that may contain errors. Entries marked "Unverified" have not been checked by a pharmacist. Always check against the pack and the leaflet.' },
      { h: '4. Batch alerts', p: 'A batch alert appears only when your batch number matches a stored record from a named source. "No alert found" means only that no match was found in the sources checked; it is not a guarantee about the medicine.' },
      { h: '5. Reminders', p: 'Reminders depend on your phone: battery saving, Do Not Disturb, silent mode or a phone that is switched off can stop them. Do not rely on MedBuddy alone for a dose you cannot miss.' },
      { h: '6. Your data', p: 'You can export, back up and delete your data at any time from Settings. How we handle it is described in the Privacy policy.' },
      { h: '7. Changes', p: 'If these terms change, the date above changes and MedBuddy shows the new version the next time you open it.' },
    ],
  },
  privacy: {
    title: 'Privacy policy', draft: true, updated: '12 Dec 2026',
    summary: [
      'No account, no ads, no tracking, nothing sold. MedBuddy is non-commercial.',
      'Your medicines, doses and journal stay on this phone. MedBuddy has no server.',
      'Backups go only where you choose to save them.',
      'You can export or delete everything at any time.',
    ],
    sections: [
      { h: '1. What we store', p: 'Only what you enter: medicine names, dose notes, reminder times, batch numbers, expiry dates, doses left in a pack, the doses you log, and your health journal. Your Settings stay on this phone.' },
      { h: '2. What we do not collect', p: 'No name, phone number, email, location, contacts or advertising ID. There is no account and no analytics.' },
      { h: '3. Search', p: 'Search runs on the medicine list inside the app. The words you type never leave this phone.' },
      { h: '4. Reminders', p: 'Reminders are scheduled on this phone. Settings → On the lock screen can hide medicine names on the locked screen.' },
      { h: '5. Sharing', p: 'Nothing leaves MedBuddy unless you share it: the timeline PDF for your doctor and the backup file go only to the app you pick in the share sheet.' },
      { h: '6. Updates', p: 'Once a day MedBuddy asks GitHub, where its releases are published, whether a newer version is out. The request carries nothing about you or your medicines; GitHub sees your IP address, as with any website. Turn it off in Profile → Check for updates. The offline version never goes online.' },
      { h: '7. Your rights', p: 'Under the Digital Personal Data Protection Act, 2023 you can see, correct and erase your data and withdraw consent. See it in Medicines and Timeline, correct it on each medicine\'s page, and erase it with Settings → Delete all my data. For a complaint, contact the grievance officer (Settings → Legal).' },
      { h: '8. How long we keep it', p: 'Until you delete it. Deleting a medicine removes its doses and timeline entries; Delete all my data removes everything.' },
    ],
  },
  disclaimer: {
    title: 'Medical disclaimer',
    sections: [
      { h: 'Decision support only', p: 'MedBuddy is a tracker. It does not diagnose, treat or prevent any condition, and it does not replace a doctor or pharmacist.' },
      { h: 'Never on your own', p: 'Do not start, stop or change a medicine, its dose or its timing because of something MedBuddy shows. Consult your doctor or pharmacist.' },
      { h: 'In an emergency', p: 'Call 112, or go to the nearest hospital.' },
    ],
  },
  credits: {
    title: 'Data credits',
    sections: [
      { h: 'MedBuddy medicine catalogue', p: 'Brand names and compositions of Indian medicines, collected from public listings. It can contain errors, so every entry from it is shown as Unverified.' },
      { h: 'MedBuddy starter list', p: 'About 55 molecules, 20 herbs, 80 brands and 9 classical formulations entered by the MedBuddy team, waiting for a pharmacist to check them.' },
      { h: 'Batch alerts', p: 'The batch alerts in this version are test records made up for development. Real alerts will name their regulator source, record number and dataset version.' },
    ],
  },
  licences: {
    title: 'Open-source licences',
    sections: [
      { h: 'Expo, React Native, React', p: 'MIT Licence. Copyright Meta Platforms, Inc. and 650 Industries, Inc.' },
      { h: 'expo-router, react-native-svg, react-native-screens and other React Native libraries', p: 'MIT Licence.' },
      { h: 'Lucide icons', p: 'ISC Licence. Copyright Lucide Contributors.' },
      { h: 'Host Grotesk, JetBrains Mono', p: 'SIL Open Font Licence 1.1.' },
      { h: 'SQLite', p: 'Public domain.' },
    ],
  },
  grievance: {
    title: 'Grievance officer', draft: true,
    sections: [
      { h: 'Who to contact', p: 'To be named before public release, as the DPDP Act, 2023 requires. Until then, open an issue on the MedBuddy project page.' },
      { h: 'What to include', p: 'What happened, when, and what you would like us to do. Do not include medicine details unless they are needed.' },
      { h: 'Response time', p: 'We aim to acknowledge within 7 days and resolve within 30 days.' },
    ],
  },
  consent: {
    title: 'Withdraw consent', draft: true,
    sections: [
      { h: 'What you agreed to', p: 'By using MedBuddy you let it store the medicines, doses and journal entries you enter, only to show them back to you and to remind you.' },
      { h: 'Withdrawing', p: 'Withdrawing consent means MedBuddy stops keeping your data. It deletes your medicines, doses, journal and "Not listed" entries from this phone and clears your settings. Export a backup first if you may want it later.' },
    ],
    action: { label: 'Withdraw and delete my data', route: '/settings/delete', testID: 'consent-delete' },
  },
  unverified: {
    title: 'What "unverified" means',
    sections: [
      { h: 'Not yet checked', p: 'A medicine marked Unverified comes from an online list or was typed in as "Not listed". A pharmacist has not checked its name or composition yet.' },
      { h: 'What to do', p: 'Compare the name, strength and composition with your pack. If something is wrong, report it from Settings → Report a wrong medicine.' },
      { h: 'Never guessed', p: 'MedBuddy never fills in what a medicine contains by guessing. Similar names are offered as suggestions for you to confirm.' },
    ],
  },
  faq: {
    title: 'Questions and answers',
    sections: [
      { h: 'Why did a reminder not ring?', p: 'Usually battery saving or a phone setting. Open Settings → Make reminders reliable and follow the steps for your phone, then send a test reminder.' },
      { h: 'Can MedBuddy tell me if two medicines are fine together?', p: 'No. MedBuddy only tracks medicines. Ask your doctor or pharmacist.' },
      { h: 'What does "Remind me later" do?', p: 'It rings again after the time you set in Settings → Remind me later, for the same dose.' },
      { h: 'How does "doses left" work?', p: 'Enter how many doses are in the pack on the medicine\'s page. Each dose you mark taken counts it down, and MedBuddy tells you when it runs low.' },
      { h: 'I changed phones. How do I keep my data?', p: 'On the old phone, Settings → Back up your data and save the file. On the new one, Settings → Restore from a backup.' },
      { h: 'Does MedBuddy cost anything?', p: 'No. It is non-commercial, with no ads and no paid features.' },
    ],
  },
  whatsnew: {
    title: "What's new",
    sections: [
      { h: '1.0', p: 'Dose alarms that ring until you answer, ring again and missed-dose nudges, quiet hours, weekend times, meal times, running-low and expiry reminders, app lock, a timeline PDF for your doctor, backup and restore, delete all my data, and updates from inside the app.' },
    ],
  },
} satisfies Record<string, Doc>;

export type DocKey = keyof typeof DOCS;
