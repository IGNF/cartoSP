import { Component, inject } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, FormGroup, FormControl, Validators } from '@angular/forms';

@Component({
    selector: 'app-contact',
    imports: [ReactiveFormsModule],
    templateUrl: './contact.component.html',
    styleUrl: './contact.component.css'
})

export class ContactComponent {

    private fb = inject(FormBuilder);
    // privatecontactService = inject(ContactService);

    sending = false;
    status: 'idle' | 'sending' | 'success' | 'error' = 'idle';
    messagesCategoriesList = [
        {value: "user-question", text: "Question sur l'utilisation de l'outil"},
        {value: "evolution", text: "Besoin d'évolution"},
        {value: "technical-problem", text: "Problème technique"}
    ]

    contactForm = new FormGroup({
        email: new FormControl('', [Validators.required, Validators.email]),
        categorie: new FormControl('user-question', Validators.required),
        message: new FormControl('', [Validators.required, Validators.minLength(10), Validators.maxLength(8000)])
    })

    isInvalid(name: string): boolean {
        const control = this.contactForm.get(name);
        return !!control && control.invalid && (control.dirty /* || control.touched */ );
    }

    onSubmit(): void {
        if (this.contactForm.invalid) {
            this.contactForm.markAllAsDirty();
            return;
        }

        console.log('HELLO');

        this.sending = true;
        this.status = 'sending';

        // this.contactService.send(this.contactForm.getRawValue()).subscribe({
        //     next: () => { this.status = 'success'; this.sending = false; this.contactForm.reset(); },
        //     error: () => { this.status = 'error'; this.sending = false; },
        // });

        // this.contactService
        // next
        // error 
    }

}
