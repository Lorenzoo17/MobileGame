import nodemailer from 'nodemailer'

export type Mailer = { sendLoginCode: (email: string, code: string) => Promise<void> }

/** Spedisce davvero, con qualsiasi servizio che dia un indirizzo SMTP (smtps://utente:chiave@server:465). */
export function createSmtpMailer(url: string, from: string): Mailer {
  const transport = nodemailer.createTransport(url)
  return {
    async sendLoginCode(email, code) {
      await transport.sendMail({
        from,
        to: email,
        subject: `${code} è il tuo codice per Tocca a te`,
        text: `Il tuo codice per entrare in Tocca a te è ${code}.\n\nVale 10 minuti e una volta sola. Non darlo a nessuno.\nSe non l'hai chiesto tu, ignora questa email.`,
      })
    },
  }
}

/** Solo per sviluppare: niente email, il codice compare nel terminale. */
export const consoleMailer: Mailer = {
  async sendLoginCode(email, code) {
    console.log(`\n  >>> Codice per ${email}: ${code}\n`)
  },
}
