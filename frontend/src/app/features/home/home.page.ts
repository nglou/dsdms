import { Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-home-page',
  templateUrl: './home.page.html',
})
export class HomePage {
  protected readonly me = inject(AuthService).me;
}
