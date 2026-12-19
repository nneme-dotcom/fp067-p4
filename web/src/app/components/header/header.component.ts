import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PushButtonComponent } from '../push-button/push-button.component';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, PushButtonComponent],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
})
export class HeaderComponent {
  protected readonly teamName = 'VBE Eagles Echternach';
  protected readonly slogan = '#goeagles';
}
