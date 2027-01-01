import {Type} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {VpdBouleFeteComponent} from './vpd-boule-fete.component';
import {VpdEtoileFilanteComponent} from './vpd-etoile-filante.component';
import {VpdFeuArtificeComponent} from './vpd-feu-artifice.component';
import {VpdPapillonFeteComponent} from './vpd-papillon-fete.component';
import {VpdSeauBullesComponent} from './vpd-seau-bulles.component';

function render<T>(component: Type<T>, inputs: Record<string, unknown>): HTMLElement {
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('Personnages du Nouvel An', () => {
  const cases = [
    {component: VpdBouleFeteComponent, prefix: 'bo', size: 160, height: 146, moods: ['idle', 'sourire', 'rire', 'dort', 'salut']},
    {component: VpdPapillonFeteComponent, prefix: 'pp', size: 160, height: 124, moods: ['coucou', 'lanterne', 'course']},
    {component: VpdEtoileFilanteComponent, prefix: 'et', size: 96, height: 40, moods: ['vol', 'dort']},
  ];

  for (const {component, prefix, size, height, moods} of cases) {
    it(`donne à chaque état sa classe et sa hauteur (${prefix})`, () => {
      for (const mood of moods) {
        const box = render<object>(component, {size, mood}).firstElementChild as HTMLElement;
        expect(box.classList).toContain(`${prefix}-${mood}`);
        expect(box.style.height).toBe(`${height}px`);
        expect(box.getAttribute('aria-hidden')).toBe('true');
      }
    });
  }

  it('dimensionne le seau à bulles', () => {
    const box = render(VpdSeauBullesComponent, {size: 160}).firstElementChild as HTMLElement;

    expect(box.style.height).toBe('150px');
  });

  it('donne des dégradés distincts à deux boules', () => {
    const first = render(VpdBouleFeteComponent, {}).querySelector('radialGradient')!.id;
    const second = render(VpdBouleFeteComponent, {}).querySelector('radialGradient')!.id;

    expect(first).not.toBe(second);
  });

  it('dessine dix rayons et dix points de la couleur demandée', () => {
    const element = render(VpdFeuArtificeComponent, {color: '#ff6f91'});

    expect(element.querySelectorAll('path').length).toBe(10);
    expect(element.querySelectorAll('circle[fill="#ff6f91"]').length).toBe(10);
    expect(element.querySelector('svg')!.getAttribute('stroke')).toBe('#ff6f91');
  });
});
