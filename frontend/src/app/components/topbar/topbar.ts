import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { ThemeService } from '../../core/services/theme.service';

/** Top bar: brand, execution-mode switch, model picker and theme toggle. */
@Component({
  selector: 'header[app-topbar]',
  imports: [FormsModule],
  templateUrl: './topbar.html',
  styleUrl: './topbar.css',
  host: { class: 'topbar' },
})
export class Topbar {
  readonly store = inject(WorkbenchStore);
  readonly theme = inject(ThemeService);
}
