import { Component, inject } from '@angular/core';
import { ReactiveFormsModule, FormGroup, FormControl, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MailContactService } from 'src/app/services/mailContact.service';

type Status = 'idle' | 'sending' | 'success' | 'error';

@Component({
    selector: 'app-contact',
    imports: [ReactiveFormsModule],
    templateUrl: './contact.component.html',
    styleUrl: './contact.component.css'
})

export class ContactComponent {

    private mailContactService = inject(MailContactService);

    sending = false;
    status: Status = 'idle';

    messagesCategoriesList = [
        {value: "user-question", text: "Question sur l'utilisation de l'outil"},
        {value: "evolution", text: "Besoin d'évolution"},
        {value: "technical-problem", text: "Problème technique"}
    ]

    contactForm = new FormGroup({
        email: new FormControl('', {nonNullable: true, validators: [
            Validators.required, 
            Validators.email, 
            Validators.pattern(/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/)]}),
        categorie: new FormControl('user-question', {nonNullable: true, validators: Validators.required}),
        message: new FormControl('', {nonNullable: true, validators: [Validators.required, Validators.minLength(10), Validators.maxLength(8000)]})
    })

    isInvalid(name: string): boolean {
        const control = this.contactForm.get(name);
        return !!control && control.invalid && (control.dirty /* || control.touched */ );
    }

    onSubmit(): void {
        if (this.sending) return;

        if (this.contactForm.invalid) {
        this.contactForm.markAllAsDirty();
        setTimeout(() => (document.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus());
        return;
        }

        this.sending = true;
        this.status = 'sending';

        this.mailContactService.send(this.contactForm.getRawValue()).subscribe({
        next: () => {
            this.status = 'success';
            this.sending = false;
            this.contactForm.reset(); // back to initial values thanks to nonNullable
        },
        error: (err: HttpErrorResponse) => {
            console.error('Error sending contact form:', err);
            this.sending = false;
        },
        });
    }
}
