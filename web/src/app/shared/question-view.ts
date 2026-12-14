import { Component, input, output } from '@angular/core';
import { Question } from '../api/models';
import { toggleChoice } from '../core/selection';

const LETTERS = 'ABCDEFGH';

/** A question with its role, stem and choices. With correctIds set, it shows which answers were right. */
@Component({
  selector: 'app-question-view',
  template: `
    @let q = question();
    <div [class.split]="!!q.role">
      @if (q.role; as role) {
        <aside class="role"><p class="eyebrow">Your role</p><h3>{{ role.title }}</h3><p>{{ role.text }}</p></aside>
      }
      <div>
        <p class="stem">{{ q.stem }}</p>
        <fieldset>
          <legend class="sel">{{ q.selectCount > 1 ? 'Select ' + q.selectCount + ' answers.' : 'Select one answer.' }}</legend>
          @for (c of q.choices; track c.id; let i = $index) {
            <label class="opt" [class.ok]="correctIds()?.includes(c.id)"
                   [class.no]="!!correctIds() && selected().includes(c.id) && !correctIds()!.includes(c.id)">
              <input [type]="q.selectCount > 1 ? 'checkbox' : 'radio'" [name]="'q-' + q.id" [value]="c.id"
                     [checked]="selected().includes(c.id)" [disabled]="locked()" (change)="pick(c.id, $event)" />
              <b aria-hidden="true">{{ letters[i] }}</b><span>{{ c.text }}</span>
            </label>
          }
        </fieldset>
      </div>
    </div>
  `,
})
export class QuestionView {
  readonly question = input.required<Question>();
  readonly selected = input<string[]>([]);
  readonly locked = input(false);
  readonly correctIds = input<string[] | null>(null);
  readonly selectedChange = output<string[]>();
  protected readonly letters = LETTERS;

  protected pick(choiceId: string, event: Event) {
    const next = toggleChoice(this.selected(), choiceId, this.question().selectCount);
    // A checkbox past the limit gets unticked again, since the pick was ignored.
    (event.target as HTMLInputElement).checked = next.includes(choiceId);
    this.selectedChange.emit(next);
  }
}
