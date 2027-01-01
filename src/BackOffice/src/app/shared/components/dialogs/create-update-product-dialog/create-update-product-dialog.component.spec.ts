import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Subject } from 'rxjs';

import { ProductSectionEnum } from '../../../enums/productSection.enum';
import { ProductFacadeService } from '../../../facades/product.facade.service';
import { ProductModel } from '../../../models/product.model';
import { CreateUpdateProductDialogComponent } from './create-update-product-dialog.component';

const product: ProductModel = {
  id: 'cash-only-1',
  name: 'Bingo',
  price: 3,
  urlImage: 'https://cdn.example.test/cash-only.png',
  productCategory: null,
  productSection: ProductSectionEnum.Bingo,
  index: 1,
  available: true,
  visibleOnWebsite: false,
  promotions: [{ quantity: 2, discountedPrice: 5 }],
};

describe('CreateUpdateProductDialogComponent', () => {
  let fixture: ComponentFixture<CreateUpdateProductDialogComponent>;
  let component: CreateUpdateProductDialogComponent;
  let facade: jasmine.SpyObj<ProductFacadeService>;
  let snackBar: jasmine.SpyObj<MatSnackBar>;
  let close: jasmine.Spy;
  let backdrop: Subject<MouseEvent>;
  let keydown: Subject<KeyboardEvent>;

  async function create(data: ProductModel | null, realTemplate = false): Promise<void> {
    close = jasmine.createSpy('close');
    backdrop = new Subject<MouseEvent>();
    keydown = new Subject<KeyboardEvent>();
    facade = jasmine.createSpyObj<ProductFacadeService>('ProductFacadeService', [
      'postCreateProduct$',
      'putUpdateProduct$',
      'putPromotions$',
    ]);
    snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);

    TestBed.configureTestingModule({
      declarations: [CreateUpdateProductDialogComponent],
      imports: [
        ReactiveFormsModule,
        MatDialogModule,
        MatFormFieldModule,
        MatInputModule,
        MatProgressSpinnerModule,
        MatSelectModule,
        MatSlideToggleModule,
      ],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        {
          provide: MatDialogRef,
          useValue: { close, backdropClick: () => backdrop, keydownEvents: () => keydown },
        },
        { provide: MatSnackBar, useValue: snackBar },
        { provide: ProductFacadeService, useValue: facade },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    if (!realTemplate) {
      TestBed.overrideComponent(CreateUpdateProductDialogComponent, { set: { template: '' } });
    }
    await TestBed.compileComponents();

    fixture = TestBed.createComponent(CreateUpdateProductDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function fillNewProduct(): void {
    component.newProductForm.patchValue({
      name: 'Bingo',
      price: '3',
      image: 'bingo.png',
      section: ProductSectionEnum.Bingo,
    });
    component.principalImage.set({ fileName: 'bingo.png', fileContent: 'data:image/png;base64,AA==' });
  }

  function setRow(index: number, quantity: string, discountedPrice: string): void {
    component.promotions.at(index).setValue({ quantity, discountedPrice });
  }

  function pressEscape(): void {
    keydown.next(new KeyboardEvent('keydown', { key: 'Escape' }));
  }

  it('preserves the public visibility choice and sends it in the form data', async () => {
    await create(product);
    expect(component.newProductForm.get('visibleOnWebsite')?.value).toBeFalse();

    const formData = (component as any).createFormData() as FormData;

    expect(formData.get('VisibleOnWebsite')).toBe('false');
  });

  it('prefills the existing promotions', async () => {
    await create({ ...product, promotions: [{ quantity: 5, discountedPrice: 11.5 }, { quantity: 2, discountedPrice: 5 }] });

    expect(component.promotions.getRawValue()).toEqual([
      { quantity: '2', discountedPrice: '5' },
      { quantity: '5', discountedPrice: '11,50' },
    ]);
    expect(component.newProductForm.valid).toBeTrue();
  });

  it('rejects quantities below 2, prices of zero or with three decimals', async () => {
    await create(product);

    for (const [quantity, price] of [['1', '2'], ['2,5', '2'], ['', '2'], ['2', '0'], ['2', '4,999'], ['2', '']]) {
      setRow(0, quantity, price);
      expect(component.newProductForm.invalid).withContext(`${quantity} / ${price}`).toBeTrue();
    }

    setRow(0, '2', '5,50');
    expect(component.newProductForm.valid).toBeTrue();
  });

  it('rejects two promotions for the same quantity', async () => {
    await create(product);

    component.addPromotion();
    setRow(1, '2', '4');

    expect(component.promotionError(1)).toContain('déjà une promotion pour 2');
    expect(component.newProductForm.invalid).toBeTrue();
  });

  it('limits a product to 10 promotions', async () => {
    await create(product);

    for (let i = 0; i < 15; i++) {
      component.addPromotion();
    }

    expect(component.promotions.length).toBe(10);
  });

  it('checks the lot price again when the unit price changes', async () => {
    await create(product);
    expect(component.promotionError(0)).toBeNull();

    component.newProductForm.get('price')!.setValue('2,50');

    expect(component.promotionError(0)).toContain('inférieur à 5 €');
    expect(component.newProductForm.invalid).toBeTrue();

    component.newProductForm.get('price')!.setValue('2,60');
    expect(component.newProductForm.valid).toBeTrue();
  });

  it('does not call the promotions API when the list is unchanged', async () => {
    await create(product);
    facade.putUpdateProduct$.and.resolveTo(product);

    await component.onYesClick();

    expect(facade.putPromotions$).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledOnceWith(product);
  });

  it('sends real numbers and closes with the last response', async () => {
    await create(product);
    const updated = { ...product, promotions: [{ quantity: 2, discountedPrice: 5.5 }] };
    facade.putUpdateProduct$.and.resolveTo(product);
    facade.putPromotions$.and.resolveTo(updated);
    component.newProductForm.get('price')!.setValue('3,50');
    setRow(0, '2', '5,50');

    await component.onYesClick();

    expect((facade.putUpdateProduct$.calls.mostRecent().args[1] as FormData).get('Price')).toBe('3.5');
    expect(facade.putPromotions$).toHaveBeenCalledOnceWith(product.id, [{ quantity: 2, discountedPrice: 5.5 }]);
    expect(close).toHaveBeenCalledOnceWith(updated);
  });

  it('sends an empty list when every promotion is removed', async () => {
    await create(product);
    facade.putUpdateProduct$.and.resolveTo(product);
    facade.putPromotions$.and.resolveTo({ ...product, promotions: [] });
    component.removePromotion(0);

    await component.onYesClick();

    expect(facade.putPromotions$).toHaveBeenCalledOnceWith(product.id, []);
  });

  it('never creates a second product when only the promotions fail', async () => {
    await create(null);
    const created = { ...product, id: 'new-1', promotions: [] };
    const complete = { ...created, promotions: [{ quantity: 2, discountedPrice: 5 }] };
    facade.postCreateProduct$.and.resolveTo(created);
    facade.putUpdateProduct$.and.resolveTo(created);
    facade.putPromotions$.and.rejectWith(new Error('500'));
    fillNewProduct();
    component.addPromotion();
    setRow(0, '2', '5');

    await component.onYesClick();

    expect(close).not.toHaveBeenCalled();
    expect(component.promotionsNotSaved()).toBeTrue();
    expect(snackBar.open.calls.mostRecent().args[0]).toBe('Le produit est enregistré, mais pas ses promotions');

    facade.putPromotions$.and.resolveTo(complete);
    await component.onYesClick();

    expect(facade.postCreateProduct$).toHaveBeenCalledTimes(1);
    expect(facade.putUpdateProduct$).toHaveBeenCalledOnceWith('new-1', jasmine.any(FormData));
    expect(close).toHaveBeenCalledOnceWith(complete);
  });

  for (const [way, dismiss] of [
    ['Cancel', () => component.onNoClick()],
    ['Escape', () => pressEscape()],
    ['the backdrop', () => backdrop.next(new MouseEvent('click'))],
  ] as const) {
    it(`returns the saved product when closed with ${way} after a partial failure`, async () => {
      await create(null);
      const created = { ...product, id: 'new-1', promotions: [] };
      facade.postCreateProduct$.and.resolveTo(created);
      facade.putPromotions$.and.rejectWith(new Error('500'));
      fillNewProduct();
      component.addPromotion();
      setRow(0, '2', '5');
      await component.onYesClick();

      dismiss();

      expect(close).toHaveBeenCalledOnceWith(created);
    });
  }

  it('returns nothing when closed with Escape without saving, and ignores it while saving', async () => {
    await create(product);

    component.isLoading.set(true);
    pressEscape();
    expect(close).not.toHaveBeenCalled();

    component.isLoading.set(false);
    pressEscape();
    expect(close).toHaveBeenCalledOnceWith(null);
  });

  it('renders the promotions block and its errors in the real template', async () => {
    await create(product, true);
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).toContain('La caisse applique la promotion toute seule');
    expect(element.querySelectorAll('[data-testid="promotion-row"]').length).toBe(1);
    expect(element.querySelector('[aria-label="Supprimer la promotion 1"]')).not.toBeNull();

    (element.querySelector('[data-testid="add-promotion"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const inputs = element.querySelectorAll<HTMLInputElement>('[data-testid="promotion-row"] input');
    expect(inputs.length).toBe(4);

    inputs[2].value = '3';
    inputs[2].dispatchEvent(new Event('input'));
    inputs[3].value = '9';
    inputs[3].dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(element.querySelector('[role="alert"]')?.textContent).toContain('inférieur à 9 €');
  });
});
