'use client';

import { motion } from 'motion/react';
import Image from 'next/image';
import { useState } from 'react';
import reportLight from './screens/report-light.png';
import reportLightPhone from './screens/report-light-phone.png';
import reportDark from './screens/report-dark.png';
import reportDarkPhone from './screens/report-dark-phone.png';
import refactoringLight from './screens/refactoring-light.png';
import refactoringLightPhone from './screens/refactoring-light-phone.png';
import refactoringDark from './screens/refactoring-dark.png';
import refactoringDarkPhone from './screens/refactoring-dark-phone.png';
import historyLight from './screens/history-light.png';
import historyLightPhone from './screens/history-light-phone.png';
import historyDark from './screens/history-dark.png';
import historyDarkPhone from './screens/history-dark-phone.png';
import searchLight from './screens/search-light.png';
import searchLightPhone from './screens/search-light-phone.png';
import searchDark from './screens/search-dark.png';
import searchDarkPhone from './screens/search-dark-phone.png';

/**
 * Taken from the running product by screenshots/screens.spec.ts. They are
 * imported, so that a new picture gets a new address and no cache keeps the old.
 */
const screens = [
  {
    id: 'report',
    label: 'Report',
    text: 'What was declared, what is unknown and what is worth fixing, beside the code.',
    pictures: {
      light: reportLight,
      dark: reportDark,
      lightPhone: reportLightPhone,
      darkPhone: reportDarkPhone,
    },
  },
  {
    id: 'refactoring',
    label: 'Refactoring',
    text: 'The original and the proposal side by side, with every check that ran or did not.',
    pictures: {
      light: refactoringLight,
      dark: refactoringDark,
      lightPhone: refactoringLightPhone,
      darkPhone: refactoringDarkPhone,
    },
  },
  {
    id: 'history',
    label: 'History',
    text: 'Every report your workspace has made, and whether its source is still kept.',
    pictures: {
      light: historyLight,
      dark: historyDark,
      lightPhone: historyLightPhone,
      darkPhone: historyDarkPhone,
    },
  },
  {
    id: 'search',
    label: 'Search',
    text: 'One shortcut opens any page, recent report or setting.',
    pictures: {
      light: searchLight,
      dark: searchDark,
      lightPhone: searchLightPhone,
      darkPhone: searchDarkPhone,
    },
  },
] as const;

/** Only the visible picture is downloaded, because hidden ones load lazily. */
const versions = [
  { version: 'light', className: 'max-sm:hidden dark:hidden' },
  { version: 'dark', className: 'hidden sm:dark:block' },
  { version: 'lightPhone', className: 'sm:hidden dark:hidden' },
  { version: 'darkPhone', className: 'hidden max-sm:dark:block' },
] as const;

export function ScreenGallery() {
  const [shown, setShown] = useState<(typeof screens)[number]>(screens[0]);
  return (
    <div>
      <fieldset>
        <legend className="sr-only">Screen to look at</legend>
        <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-sunken p-1 sm:inline-grid sm:grid-cols-4">
          {screens.map((screen) => (
            <label
              key={screen.id}
              className="grid min-h-10 place-items-center rounded-[7px] px-5 text-sm font-semibold text-muted transition-colors duration-150 hover:text-ink has-checked:bg-fill has-checked:text-on-fill has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="screen"
                value={screen.id}
                checked={shown.id === screen.id}
                onChange={() => setShown(screen)}
                className="sr-only"
              />
              {screen.label}
            </label>
          ))}
        </div>
      </fieldset>
      <p role="status" className="mt-4 max-w-[60ch] text-muted">
        {shown.text}
      </p>
      <motion.div
        key={shown.id}
        initial={{ opacity: 0.4 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
        className="mt-6 aspect-[390/700] overflow-hidden border border-line-strong bg-page shadow-float sm:aspect-[1280/800]"
      >
        {versions.map(({ version, className }) => (
          // Served as they are. They are small already, and compressing them again blurs the text.
          <Image
            key={version}
            src={shown.pictures[version]}
            alt={`The ${shown.label.toLowerCase()} screen in Tracefold`}
            unoptimized
            className={`h-auto w-full ${className}`}
          />
        ))}
      </motion.div>
    </div>
  );
}
