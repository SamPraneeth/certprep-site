/**
 * Works out the new picks after a choice is clicked. With one answer allowed the click replaces the pick;
 * with more allowed it adds or removes, and a pick beyond the number allowed is ignored.
 */
export function toggleChoice(selected: string[], choiceId: string, selectCount: number): string[] {
  if (selectCount <= 1) {
    return [choiceId];
  }
  if (selected.includes(choiceId)) {
    return selected.filter(id => id !== choiceId);
  }
  return selected.length >= selectCount ? selected : [...selected, choiceId];
}
