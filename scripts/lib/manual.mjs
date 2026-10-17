/**
 * Manual test intelligence (#553): for each story shipped into a sprint, what needs a person —
 * exploratory, usability, accessibility judgement — planned as timeboxed charters, and an
 * automation verdict per acceptance criterion with its reason. Rules, not a model (ADR 0011):
 * candidacy from stability, frequency (risk), the oracle (can a machine judge the result), data and
 * cost.
 */

/** Words that say a person must judge the result: no machine oracle. */
const HUMAN_ORACLE =
  /\b(looks?|feels?|clear(ly)?|intuitive|easy|easily|readable|pleasant|understand\w*|confusing|natural|friendly|appealing|obvious)\b/i;
/** Accessibility a checker decides in part (contrast, roles, labels, focus) but a person completes. */
const PARTLY_AUTOMATABLE = /\b(contrast|aria|wcag|label(s|led)?|focus|keyboard|screen reader|accessib\w*)\b/i;
const USABILITY = /\b(usab\w*|user experience|ux|journey|flow|discoverab\w*)\b/i;
/** Hard to automate for cost: devices, hardware, third parties without sandboxes, printing. */
const COSTLY = /\b(device|hardware|camera|bluetooth|nfc|print\w*|sms|phone call|biometric)\b/i;

/**
 * Verdict for one criterion: automated (a case already verifies it), automate fully, automate partly
 * (a checker covers part, a person the rest), manual, or manual for now (the feature is still
 * changing). The reason names the rule that decided.
 */
export function automationVerdict(criterion, { automated = false, volatile = false, exposure = 0 } = {}) {
  const text = criterion.text;
  if (automated) return { verdict: 'automated', reason: 'a case tagged with this criterion already runs' };
  if (HUMAN_ORACLE.test(text))
    return {
      verdict: 'manual',
      reason: `a person judges the result ("${HUMAN_ORACLE.exec(text)[0]}"): no machine oracle`,
    };
  if (PARTLY_AUTOMATABLE.test(text))
    return {
      verdict: 'automate partly',
      reason: `a checker covers the measurable part (${PARTLY_AUTOMATABLE.exec(text)[0]}); a person judges the rest`,
    };
  if (volatile)
    return { verdict: 'manual for now', reason: 'the story is still changing: automate once it is stable' };
  if (COSTLY.test(text))
    return {
      verdict: exposure >= 12 ? 'automate partly' : 'manual',
      reason: `costly to automate (${COSTLY.exec(text)[0]})${exposure >= 12 ? ', but the risk is high: automate the reachable part' : ''}`,
    };
  return {
    verdict: 'automate fully',
    reason:
      exposure >= 8
        ? 'machine-checkable and high risk: it belongs in regression'
        : 'machine-checkable and repeatable',
  };
}

const timebox = (exposure) => (exposure >= 12 ? 90 : exposure >= 8 ? 60 : 30);

/**
 * The manual test plan for one story: charters by type, the levels, the owner and the timebox.
 * Exploratory always for a new story; usability and accessibility judgement when its criteria or the
 * client's facts call for them.
 */
export function manualPlan(story, { risk, owner, facts = [], kinds = new Set() }) {
  const criteria = story.criteria;
  const exposure = risk?.exposure ?? 0;
  const focus = (re) => criteria.filter((c) => re.test(c.text)).map((c) => c.id);
  const charters = [
    {
      type: 'exploratory',
      level: 'system',
      charter: `Explore ${story.title.toLowerCase()} with ${criteria.length ? criteria.map((c) => c.id).join(', ') : 'its intent'} as the map to discover ${risk ? risk.risk.replace(/\.$/, '').toLowerCase() : 'what the criteria miss'}`,
      criteria: criteria.map((c) => c.id),
    },
  ];
  const usability = focus(new RegExp(`${USABILITY.source}|${HUMAN_ORACLE.source}`, 'i'));
  if (usability.length)
    charters.push({
      type: 'usability',
      level: 'acceptance',
      charter: `Walk ${story.title.toLowerCase()} as a first-time user and judge ${usability.join(', ')}`,
      criteria: usability,
    });
  const a11y = focus(PARTLY_AUTOMATABLE);
  // Accessibility judgement needs a screen to judge: not for a story verified only through an API.
  const screen = !kinds.size || kinds.has('web') || kinds.has('mobile');
  const reader =
    kinds.has('mobile') && !kinds.has('web') ? 'TalkBack or VoiceOver' : 'a keyboard and a screen reader';
  if (screen && (a11y.length || facts.includes('accessibility-required')))
    charters.push({
      type: 'accessibility judgement',
      level: 'system',
      charter: `Use ${story.title.toLowerCase()} with ${reader}; judge what the automated checks cannot${a11y.length ? ` (${a11y.join(', ')})` : ''}`,
      criteria: a11y,
    });
  return charters.map((c, i) => ({ id: i + 1, ...c, owner, timeboxMinutes: timebox(exposure) }));
}
