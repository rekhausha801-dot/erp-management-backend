import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST') || 'smtp.ethereal.email';
    const port = Number(this.configService.get<string>('SMTP_PORT')) || 587;
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');

    if (user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      this.logger.log(`MailService initialized with SMTP host: ${host}`);
    } else {
      // In development when credentials are not yet supplied, create a fallback or mock transport
      this.transporter = nodemailer.createTransport({
        host: 'localhost',
        port: 1025,
        ignoreTLS: true,
      });
      this.logger.warn('SMTP credentials not fully provided; using local fallback transport.');
    }
  }

  async sendEmployeeCredentials(params: {
    to: string;
    employeeName: string;
    employeeId: string;
    loginId: string;
    temporaryPassword: string;
    loginUrl?: string;
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const loginUrl =
      params.loginUrl ||
      this.configService.get<string>('FRONTEND_URL') ||
      'http://localhost:5173/login';

    const subject = 'Your Employee ERP Login Credentials';

    const text = `Hello ${params.employeeName},

Your employee account has been created successfully.

Employee ID: ${params.employeeId}
Login ID: ${params.loginId}
Temporary Password: ${params.temporaryPassword}

Login URL: ${loginUrl}

Please log in using these credentials and change your temporary password immediately.

For security reasons, do not share your login credentials with anyone.

Regards,
ERP Administration Team`;

    const html = `
    <div style="font-family: Arial, sans-serif; background-color: #F8F9FE; padding: 24px;">
      <div style="max-width: 580px; margin: 0 auto; background-color: #FFFFFF; border-radius: 16px; border: 1px solid #EDE9FE; overflow: hidden; box-shadow: 0 4px 12px rgba(76, 29, 149, 0.05);">
        <div style="background: linear-gradient(135deg, #4C1D95 0%, #6D28D9 100%); padding: 24px 28px; color: #FFFFFF;">
          <h2 style="margin: 0; font-size: 20px; font-weight: 800;">Universal ERP - Employee Welcome</h2>
          <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">Your account is ready</p>
        </div>
        <div style="padding: 28px; color: #1F2937; line-height: 1.6;">
          <p style="font-size: 15px; margin-top: 0;">Hello <strong>${params.employeeName}</strong>,</p>
          <p>Your employee account has been created successfully. Below are your official ERP credentials:</p>
          
          <div style="background-color: #F9F8FE; border: 1px solid #E9D5FF; border-radius: 12px; padding: 18px 20px; margin: 20px 0;">
            <p style="margin: 6px 0; font-size: 14px;"><strong>Employee ID:</strong> <span style="color: #4C1D95; font-family: monospace; font-size: 15px; font-weight: 700;">${params.employeeId}</span></p>
            <p style="margin: 6px 0; font-size: 14px;"><strong>Login ID:</strong> <span style="color: #4C1D95; font-family: monospace; font-size: 15px; font-weight: 700;">${params.loginId}</span></p>
            <p style="margin: 6px 0; font-size: 14px;"><strong>Temporary Password:</strong> <span style="background-color: #EDE9FE; color: #3B0764; padding: 3px 8px; border-radius: 6px; font-family: monospace; font-size: 15px; font-weight: 700;">${params.temporaryPassword}</span></p>
          </div>

          <div style="text-align: center; margin: 28px 0;">
            <a href="${loginUrl}" style="background: linear-gradient(135deg, #4C1D95 0%, #3B0764 100%); color: #FFFFFF; text-decoration: none; padding: 12px 28px; border-radius: 10px; font-weight: 800; font-size: 14px; display: inline-block;">Log in to ERP Portal</a>
          </div>

          <p style="font-size: 13px; color: #4B5563;">Please log in using these credentials and change your temporary password immediately.</p>
          <p style="font-size: 12px; color: #9CA3AF; margin-bottom: 0;">For security reasons, do not share your login credentials with anyone.</p>
        </div>
        <div style="background-color: #F8FAFC; border-top: 1px solid #E2E8F0; padding: 14px 28px; font-size: 12px; color: #64748B; text-align: center;">
          Regards,<br /><strong>ERP Administration Team</strong>
        </div>
      </div>
    </div>
    `;

    try {
      const from = this.configService.get<string>('SMTP_FROM') || '"Universal ERP Administration" <noreply@universalerp.com>';
      const info = await this.transporter.sendMail({
        from,
        to: params.to,
        subject,
        text,
        html,
      });
      this.logger.log(`Credentials email sent to ${params.to} (MessageID: ${info.messageId})`);
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      this.logger.error(`Failed to send email to ${params.to}: ${err.message}`);
      return { success: false, error: err.message };
    }
  }

  async sendPasswordResetLink(params: {
    to: string;
    employeeName: string;
    resetToken: string;
    resetUrl?: string;
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL') || 'http://localhost:5173';
    const resetUrl =
      params.resetUrl ||
      `${frontendUrl}/reset-password?token=${params.resetToken}&email=${encodeURIComponent(params.to)}`;

    const subject = 'Your Password Reset Link - Universal ERP';

    const text = `Hello ${params.employeeName},

We received a request to reset your password. Use the link below to set a new password:

${resetUrl}

This link is valid for 15 minutes and can only be used once.

If you did not request this, please ignore this email.

Regards,
ERP Administration Team`;

    const html = `
    <div style="font-family: Arial, sans-serif; background-color: #F8F9FE; padding: 24px;">
      <div style="max-width: 580px; margin: 0 auto; background-color: #FFFFFF; border-radius: 16px; border: 1px solid #EDE9FE; overflow: hidden; box-shadow: 0 4px 12px rgba(76, 29, 149, 0.05);">
        <div style="background: linear-gradient(135deg, #4C1D95 0%, #6D28D9 100%); padding: 24px 28px; color: #FFFFFF;">
          <h2 style="margin: 0; font-size: 20px; font-weight: 800;">Password Reset Request</h2>
        </div>
        <div style="padding: 28px; color: #1F2937; line-height: 1.6;">
          <p style="font-size: 15px; margin-top: 0;">Hello <strong>${params.employeeName}</strong>,</p>
          <p>We received a request to reset your account password. Click the button below to set a new password:</p>

          <div style="text-align: center; margin: 28px 0;">
            <a href="${resetUrl}" style="background: linear-gradient(135deg, #4C1D95 0%, #3B0764 100%); color: #FFFFFF; text-decoration: none; padding: 12px 28px; border-radius: 10px; font-weight: 800; font-size: 14px; display: inline-block;">Reset Password</a>
          </div>

          <p style="font-size: 13px; color: #4B5563;">This link is valid for 15 minutes and can only be used once.</p>
          <p style="font-size: 12px; color: #9CA3AF; margin-bottom: 0;">If you did not request this, please ignore this email.</p>
        </div>
        <div style="background-color: #F8FAFC; border-top: 1px solid #E2E8F0; padding: 14px 28px; font-size: 12px; color: #64748B; text-align: center;">
          Regards,<br /><strong>ERP Administration Team</strong>
        </div>
      </div>
    </div>
    `;

    try {
      const from = this.configService.get<string>('SMTP_FROM') || '"Universal ERP Administration" <noreply@universalerp.com>';
      const info = await this.transporter.sendMail({
        from,
        to: params.to,
        subject,
        text,
        html,
      });
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      this.logger.error(`Failed to send password reset email to ${params.to}: ${err.message}`);
      return { success: false, error: err.message };
    }
  }

  async sendRawEmail(params: {
    to: string;
    subject: string;
    text: string;
    html?: string;
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      const from = this.configService.get<string>('SMTP_FROM') || '"Universal ERP Administration" <noreply@universalerp.com>';
      const info = await this.transporter.sendMail({
        from,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html || `<p>${params.text}</p>`,
      });
      return { success: true, messageId: info.messageId };
    } catch (err: any) {
      this.logger.error(`Failed to send email to ${params.to}: ${err.message}`);
      return { success: false, error: err.message };
    }
  }
}
