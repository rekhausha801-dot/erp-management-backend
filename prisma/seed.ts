import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function seed() {
  const password = await bcrypt.hash('123', 12);

  // 1. Ensure Company
  let company = await prisma.company.findFirst();
  if (!company) {
    company = await prisma.company.create({
      data: {
        name: 'PQR Solutions & Services',
        email: 'info@pqrsolutions.com',
      },
    });
  }

  // 2. Ensure Admin User
  let admin = await prisma.user.findFirst({ where: { email: 'admin@abctraders.com' } });
  if (!admin) {
    admin = await prisma.user.create({
      data: {
        email: 'admin@abctraders.com',
        password,
        firstName: 'Admin',
        lastName: 'Manager',
      },
    });
    await prisma.userCompany.create({
      data: {
        userId: admin.id,
        companyId: company.id,
        role: Role.ADMIN,
      },
    });
  }

  // 3. Ensure Employee User
  let empUser = await prisma.user.findFirst({ where: { email: 'employee@pqrservices.com' } });
  if (!empUser) {
    empUser = await prisma.user.create({
      data: {
        email: 'employee@pqrservices.com',
        password,
        firstName: 'Rekha',
        lastName: 'Employee',
      },
    });
    await prisma.userCompany.create({
      data: {
        userId: empUser.id,
        companyId: company.id,
        role: Role.EMPLOYEE,
      },
    });
  }

  // 4. Ensure Employee Profile
  let empProfile = await prisma.employee.findFirst({ where: { companyId: company.id, email: empUser.email } });
  if (!empProfile) {
    empProfile = await prisma.employee.create({
      data: {
        companyId: company.id,
        userId: empUser.id,
        employeeCode: 'EMP-001',
        firstName: 'Rekha',
        lastName: 'Employee',
        email: empUser.email,
        joiningDate: new Date('2026-01-01'),
      },
    });
  }

  console.log('Seeded successfully: Company ID:', company.id, 'Employee User:', empUser.email);
}

seed().catch(console.error).finally(() => prisma.$disconnect());
