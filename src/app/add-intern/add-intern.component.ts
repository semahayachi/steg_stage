import { Component } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router'; // ✅ ADDED
import emailjs from 'emailjs-com';

@Component({
  selector: 'app-add-intern',
  templateUrl: './add-intern.component.html',
  styleUrls: ['./add-intern.component.css']
})
export class AddInternComponent {
  cin = '';
  nom = '';
  prenom = '';
  email = '';
  telephone = '';
  institut = '';
  specialite = '';
  dateDebut = '';
  dateFin = '';
  objetStage = '';
  message = '';

  // EmailJS
  private readonly EMAILJS_SERVICE_ID = 'service_qi2b3r9';
  private readonly EMAILJS_TEMPLATE_ID = 'template_8lm7wtf';
  private readonly EMAILJS_PUBLIC_KEY = 'PvNx-6TZv4qQ_YGje';
  private readonly ADMIN_EMAIL: string | null = null;

  // Twilio Function URL (PUBLIC + CORS enabled in the function)
  private readonly TWILIO_FUNCTION_URL = 'https://intern-sms-9154.twil.io/send-sms';

  // TEST → PROD switch
  private readonly USE_TEST_NUMBER = true;           // set to false to send to the form number
  private readonly TEST_TO = '+21653989935';         // your test number (E.164)

  constructor(private http: HttpClient, private router: Router) {} // ✅ ADDED router

  ajouterStagiaire() {
    if (!this.cin || !this.nom || !this.prenom || !this.email) {
      this.message = '❌ Veuillez remplir les champs obligatoires';
      return;
    }

    const stagiaire = {
      cin: this.cin,
      nom: this.nom,
      prenom: this.prenom,
      email: this.email,
      telephone: this.telephone,
      institut: this.institut,
      specialite: this.specialite,
      dateDebut: this.dateDebut,
      dateFin: this.dateFin,
      objetStage: this.objetStage
    };

    this.http.post<any>('http://localhost:3000/api/ajouter-stagiaire', stagiaire)
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.message = '✅ Stagiaire ajouté avec succès !';

            // Emails
            this.envoyerEmailStagiaire(stagiaire);
            if (this.ADMIN_EMAIL) this.envoyerEmailAdmin(stagiaire);

            // SMS via Twilio Function
            this.envoyerSmsTwilio(stagiaire);

            // Reset
            this.resetForm();

            // ✅ ADD: toast + redirect
            this.showToast('Stagiaire ajouté avec succès');
            this.router.navigate(['/gestion-stagiaires']); // change path if your route differs
          } else {
            this.message = '❌ ' + (res?.message || 'Ajout non confirmé par le serveur.');
          }
        },
        error: (err) => {
          console.error(err);
          this.message = '⚠️ Erreur de connexion au serveur.';
        }
      });
  }

  resetForm() {
    this.cin = this.nom = this.prenom = this.email = '';
    this.telephone = this.institut = this.specialite = '';
    this.dateDebut = this.dateFin = this.objetStage = '';
  }

  // ========== Twilio helper ==========
  private envoyerSmsTwilio(st: any) {
    const toRaw = this.USE_TEST_NUMBER ? this.TEST_TO : (st?.telephone || '');
    if (!toRaw.trim()) {
      console.warn('Twilio SMS non envoyé: téléphone manquant');
      return;
    }

    const to = this.toE164TN(toRaw);
    const body = this.USE_TEST_NUMBER
      ? 'Test SMS depuis mon appli'
      : `Bienvenue ${st?.prenom || ''} ${st?.nom || ''}! Votre inscription stagiaire a été enregistrée ✅`;

    // POST en x-www-form-urlencoded (compatible Twilio Functions)
    const payload = new URLSearchParams();
    payload.set('to', to);
    payload.set('body', body);

    this.http.post<{ ok?: boolean; sid?: string; error?: string }>(
      this.TWILIO_FUNCTION_URL,
      payload.toString(),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, withCredentials: false }
    ).subscribe({
      next: (resp) => {
        if (resp && typeof resp === 'object') {
          if (resp.ok) {
            console.log('Twilio SMS envoyé:', resp);
            // Optionnel: afficher un petit message
            // this.message = '📩 SMS envoyé.';
          } else if ('error' in resp) {
            console.warn('Twilio a renvoyé une erreur:', resp.error);
            this.message = '⚠️ SMS non envoyé: ' + resp.error;
          } else {
            console.warn('Réponse vide/illisible de la Function:', resp);
            this.message = '⚠️ SMS non envoyé (réponse vide — vérifie CORS dans la Function).';
          }
        } else {
          console.warn('Réponse non JSON de la Function.');
          this.message = '⚠️ SMS non envoyé (réponse non JSON — vérifie CORS).';
        }
      },
      error: (e) => {
        console.warn('Échec envoi SMS Twilio:', e);
        this.message = '⚠️ SMS non envoyé (vérifie la Function, CORS ou l’expéditeur).';
      }
    });
  }

  // Tunisie → E.164 (+216)
  private toE164TN(phone: string): string {
    const raw = (phone || '').trim();
    if (/^\+216\d{8}$/.test(raw)) return raw;
    const digits = raw.replace(/\D/g, '');
    if (digits.startsWith('216') && digits.length === 11) return '+' + digits;
    if (digits.length === 8) return '+216' + digits;
    if (digits.length === 9 && digits.startsWith('0')) return '+216' + digits.slice(1);
    return raw; // already E.164 for another country, or leave as is
  }

  // ========== EmailJS ==========
  private envoyerEmailStagiaire(st: any) {
    emailjs.send(
      this.EMAILJS_SERVICE_ID,
      this.EMAILJS_TEMPLATE_ID,
      {
        to_email: st.email,
        nom: st.nom,
        prenom: st.prenom,
        cin: st.cin,
        institut: st.institut,
        specialite: st.specialite,
        date_debut: st.dateDebut,
        date_fin: st.dateFin,
        objet_stage: st.objetStage
      },
      this.EMAILJS_PUBLIC_KEY
    )
    .then(() => console.log('EmailJS: mail stagiaire envoyé'))
    .catch((e) => console.warn('EmailJS: échec envoi mail stagiaire', e));
  }

  private envoyerEmailAdmin(st: any) {
    if (!this.ADMIN_EMAIL) return;
    emailjs.send(
      this.EMAILJS_SERVICE_ID,
      this.EMAILJS_TEMPLATE_ID,
      {
        to_email: this.ADMIN_EMAIL,
        nom: st.nom,
        prenom: st.prenom,
        cin: st.cin,
        institut: st.institut,
        specialite: st.specialite,
        date_debut: st.dateDebut,
        date_fin: st.dateFin,
        objet_stage: st.objetStage
      },
      this.EMAILJS_PUBLIC_KEY
    )
    .then(() => console.log('EmailJS: copie admin envoyée'))
    .catch((e) => console.warn('EmailJS: échec envoi copie admin', e));
  }

  // ✅ ADD: tiny toast (no dependency)
  private showToast(text: string) {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `
      position: fixed; right: 16px; top: 16px; z-index: 10000;
      background: #16a34a; color: #fff; padding: 10px 14px;
      border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,.15);
      font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial;
    `;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2000);
  }
}
