import {Component, inject, OnInit, signal, ChangeDetectionStrategy} from '@angular/core';
import {AbstractControl, FormArray, FormBuilder, FormGroup, ValidationErrors, Validators} from "@angular/forms";
import {hasModifierKey} from "@angular/cdk/keycodes";
import {FileUploadInterface} from "../../../interfaces/fileUpload.interface";
import {MatSnackBar} from "@angular/material/snack-bar";
import {MAT_DIALOG_DATA, MatDialogRef} from "@angular/material/dialog";
import {
  CreationUpdatePartieComponent
} from "../../../../feature/event-detail/components/bingo-event/components/dialogs/creation-partie/creation-update-partie.component";
import {ProductModel, PromotionModel} from "../../../models/product.model";
import {ProductFacadeService} from "../../../facades/product.facade.service";
import {ProductSectionEnum} from "../../../enums/productSection.enum";
import {ImageUtils} from "../../../utils/image.utils";
import {ProductCategoryEnum} from "../../../enums/productCategory.enum";
import {
  formatAmount,
  MAX_PROMOTIONS,
  parseAmount,
  promotionRowErrors,
  PromotionRow,
  samePromotions,
  toPromotion
} from "./promotion-rules";

@Component({
    selector: 'app-create-update-product-dialog',
    templateUrl: './create-update-product-dialog.component.html',
    styleUrl: './create-update-product-dialog.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class CreateUpdateProductDialogComponent implements OnInit {
  newProductForm: FormGroup;
  isLoading = signal(false);
  hasValidationErrors = signal(false);
  updateProduct = signal<ProductModel | null>(null);
  principalImage = signal<FileUploadInterface>({fileName: '', fileContent: ''});

  promotionsNotSaved = signal(false);

  section = signal<ProductSectionEnum | null>(null);
  category = signal<ProductCategoryEnum | null>(null);
  protected readonly ProductCategoryEnum = ProductCategoryEnum;
  protected readonly ProductSectionEnum = ProductSectionEnum;
  protected readonly MAX_PROMOTIONS = MAX_PROMOTIONS;
  private readonly fb = inject(FormBuilder);
  private readonly productFacadeService = inject(ProductFacadeService);
  private readonly _snackBar = inject(MatSnackBar);
  private readonly _dialogRef = inject(MatDialogRef<CreationUpdatePartieComponent>)
  private readonly _data = inject<ProductModel | null>(MAT_DIALOG_DATA);

  /** Produit déjà enregistré pendant cette ouverture : il doit revenir à la liste à la fermeture. */
  private savedProduct: ProductModel | null = null;
  /** Promotions connues du serveur ; `null` après un échec, car on ne sait plus ce qu'il a gardé. */
  private savedPromotions: PromotionModel[] | null = this._data?.promotions ?? [];

  constructor() {
    this.updateProduct.set(this._data);

    this.newProductForm = this.fb.group({
      name: ['', Validators.required],
      image: [null, Validators.required],
      price: [null, [Validators.required, Validators.pattern(/^\d+([.,]\d{1,2})?$/)]],
      section: [null, Validators.required],
      category: [null, null],
      available: [true, null],
      visibleOnWebsite: [true, null],
      promotions: this.fb.array([]),
    }, {validators: (form: AbstractControl) => this._validatePromotions(form)});

    [...(this._data?.promotions ?? [])]
      .sort((a, b) => a.quantity - b.quantity)
      .forEach((promotion) => this.promotions.push(this._createPromotionGroup(
        String(promotion.quantity), formatAmount(promotion.discountedPrice))));

    if (this.updateProduct() !== null) {
      this.section.set(this.updateProduct()!.productSection);
      this.category.set(this.updateProduct()!.productCategory);

      this.newProductForm.get('name')?.setValue(this.updateProduct()!.name);
      this.newProductForm.get('price')?.setValue(this.updateProduct()!.price);
      this.newProductForm.get('section')?.setValue(this.updateProduct()!.productSection);
      this.newProductForm.get('category')?.setValue(this.updateProduct()!.productCategory);
      this.newProductForm.get('available')?.setValue(this.updateProduct()!.available);
      this.newProductForm.get('visibleOnWebsite')?.setValue(this.updateProduct()!.visibleOnWebsite);

      const fileName = this.updateProduct()!.urlImage.split('/').pop();
      this.principalImage.set({fileName: fileName!, fileContent: new URL(this.updateProduct()!.urlImage)});
      this.newProductForm.get('image')?.setValue(fileName);
    }
  }

  get promotions(): FormArray<FormGroup> {
    return this.newProductForm.get('promotions') as FormArray<FormGroup>;
  }

  ngOnInit(): void {
    // Échap et le clic à côté fermaient sans résultat : un produit enregistré sans
    // ses promotions n'aurait alors jamais rejoint la liste.
    this._dialogRef.disableClose = true;
    this._dialogRef.backdropClick().subscribe(() => this._dismiss());
    this._dialogRef.keydownEvents().subscribe((event: KeyboardEvent) => {
      if (event.key === 'Escape' && !hasModifierKey(event)) {
        event.preventDefault();
        this._dismiss();
      }
    });

    this.newProductForm.get('section')?.valueChanges!.subscribe((value) => {
      this.section.set(value);
      this._changeValidators(value);
    })

    this.newProductForm.get('category')?.valueChanges!.subscribe((value) => {
      this.category.set(value);
    })
  }

  /**
   * Le champ fichier n'est pas relié au formulaire (voir le gabarit) : c'est ici
   * qu'on répercute la sélection sur l'aperçu et sur le contrôle `image`, qui ne
   * sert plus qu'à porter la validation « une image est obligatoire ».
   */
  onImageSelected(input: HTMLInputElement): void {
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    ImageUtils.onFileSelected(input, this.principalImage);

    const control = this.newProductForm.get('image');
    control?.setValue(file.name);
    control?.markAsDirty();
  }

  addPromotion(): void {
    if (this.promotions.length < MAX_PROMOTIONS) {
      this.promotions.push(this._createPromotionGroup('', ''));
      this.promotions.markAsDirty();
    }
  }

  removePromotion(index: number): void {
    this.promotions.removeAt(index);
    this.promotions.markAsDirty();
  }

  /** Message à afficher sous la ligne, une fois la saisie commencée ou la validation tentée. */
  promotionError(index: number): string | null {
    const row = this.promotions.at(index);
    const {quantity, discountedPrice} = row.getRawValue() as PromotionRow;
    const isFilled = !!quantity.trim() && !!discountedPrice.trim();

    if (!row.touched && !isFilled && !this.hasValidationErrors()) {
      return null;
    }

    return promotionRowErrors(this.promotions.getRawValue() as PromotionRow[], this.newProductForm.get('price')?.value)[index];
  }

  onNoClick(): void {
    this._dialogRef.close(this.savedProduct);
  }

  async onYesClick(): Promise<void> {
    if (this.newProductForm.invalid) {
      // Le bouton ne faisait rien et les erreurs de saisie partaient dans la
      // console : de l'extérieur, la modale paraissait bloquée.
      this.newProductForm.markAllAsTouched();
      this.hasValidationErrors.set(true);
      return;
    }

    this.hasValidationErrors.set(false);
    this.promotionsNotSaved.set(false);
    this.isLoading.set(true);

    const isCreation = this._data === null;
    const promotions = (this.promotions.getRawValue() as PromotionRow[]).map(toPromotion);
    const current = this.updateProduct();
    let product: ProductModel;

    try {
      product = current === null
        ? await this.productFacadeService.postCreateProduct$(this.createFormData())
        : await this.productFacadeService.putUpdateProduct$(current.id, this.createFormData());
    } catch {
      this._notify(current === null
        ? "Erreur lors de la création du produit"
        : "Erreur lors de la modification de ce produit");
      this.isLoading.set(false);
      return;
    }

    this._keepSavedProduct(product);

    if (this.savedPromotions === null || !samePromotions(promotions, this.savedPromotions)) {
      try {
        product = await this.productFacadeService.putPromotions$(product.id, promotions);
      } catch {
        this.savedPromotions = null;
        this.promotionsNotSaved.set(true);
        this._notify("Le produit est enregistré, mais pas ses promotions");
        this.isLoading.set(false);
        return;
      }
    }

    this._notify(isCreation ? "Le produit a bien été créé" : "Le produit a bien été modifié");
    this.isLoading.set(false);
    this._dialogRef.close(product);
  }

  private _dismiss(): void {
    if (!this.isLoading()) {
      this.onNoClick();
    }
  }

  /** Un nouvel essai doit modifier ce produit, et non en créer un second. */
  private _keepSavedProduct(product: ProductModel): void {
    this.savedProduct = product;
    this.updateProduct.set(product);
    this.principalImage.set({fileName: product.urlImage.split('/').pop()!, fileContent: new URL(product.urlImage)});
  }

  private _notify(message: string): void {
    this._snackBar.open(message, "Fermer", {
      duration: 2000,
      horizontalPosition: "end",
      verticalPosition: "top"
    });
  }

  private _createPromotionGroup(quantity: string, discountedPrice: string): FormGroup {
    return this.fb.group({quantity: [quantity], discountedPrice: [discountedPrice]});
  }

  /** Porté par le formulaire entier : la règle du prix du lot dépend aussi du prix unitaire. */
  private _validatePromotions(form: AbstractControl): ValidationErrors | null {
    const rows = (form.get('promotions') as FormArray).getRawValue() as PromotionRow[];
    const errors = promotionRowErrors(rows, form.get('price')?.value);
    return errors.some((error) => error !== null) ? {promotions: true} : null;
  }

  private _changeValidators(value: ProductSectionEnum) {
    if (value === ProductSectionEnum.Bar) {
      this.newProductForm.get('category')?.setValidators([Validators.required]);
    } else {
      this.newProductForm.get('category')?.clearValidators();
    }
  }

  private createFormData() {
    const formData = new FormData();

    formData.append("Name", this.newProductForm.get('name')?.value);
    // L'API lit les nombres en culture invariante : « 3,50 » y vaudrait 350.
    const price = this.newProductForm.get('price')?.value;
    formData.append("Price", String(parseAmount(price) ?? price));
    formData.append("ProductSection", this.newProductForm.get('section')?.value);
    formData.append("Available", this.newProductForm.get('available')?.value);
    formData.append("VisibleOnWebsite", this.newProductForm.get('visibleOnWebsite')?.value);

    if (this.section() === ProductSectionEnum.Bar) {
      formData.append("ProductCategory", this.newProductForm.get('category')?.value);
    }

    if (typeof this.principalImage().fileContent !== 'string') {
      formData.append("UrlImage", this.principalImage().fileContent as string);
    } else {
      formData.append("Image", ImageUtils.createBlobFromImage(this.principalImage().fileContent as string), this.principalImage().fileName);
    }

    return formData;
  }
}
