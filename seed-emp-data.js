const { PrismaClient } = require('./node_modules/@prisma/client');
const p = new PrismaClient();

async function seed() {
  const company = await p.company.findFirst();
  if (!company) { console.log('No company found'); return; }
  const companyId = company.id;

  // Departments
  const deptsData = [
    { name: 'Service', code: 'DEP-SRV', description: 'Field and in-house servicing' },
    { name: 'Support', code: 'DEP-SPT', description: 'Customer support and helpdesk' },
    { name: 'Admin', code: 'DEP-ADM', description: 'General administration' },
    { name: 'Sales', code: 'DEP-SLS', description: 'Sales and customer accounts' }
  ];

  const createdDepts = {};
  for (const d of deptsData) {
    const record = await p.department.upsert({
      where: { companyId_name: { companyId, name: d.name } },
      update: {},
      create: { companyId, ...d }
    });
    createdDepts[d.name] = record.id;
  }

  // Designations
  const desigsData = [
    { name: 'Technician', code: 'DES-TECH', description: 'Technical specialist' },
    { name: 'Senior Technician', code: 'DES-SRTECH', description: 'Senior expert technician' },
    { name: 'Field Engineer', code: 'DES-FE', description: 'On-site service engineer' },
    { name: 'Support Executive', code: 'DES-SUPP', description: 'Helpdesk executive' },
    { name: 'Service Manager', code: 'DES-MGR', description: 'Service department manager' }
  ];

  const createdDesigs = {};
  for (const des of desigsData) {
    const record = await p.designation.upsert({
      where: { companyId_name: { companyId, name: des.name } },
      update: {},
      create: { companyId, ...des }
    });
    createdDesigs[des.name] = record.id;
  }

  // Update existing employees with clean codes (EMP-001, EMP-002, EMP-003, EMP-004), departments, designations, branches
  await p.employee.updateMany({
    where: { employeeCode: 'EMP-001' },
    data: {
      firstName: 'Ramesh',
      lastName: 'Kumar',
      city: 'Chennai',
      departmentId: createdDepts['Service'],
      designationId: createdDesigs['Technician']
    }
  });

  await p.employee.updateMany({
    where: { employeeCode: 'EMP-TEST-2519' },
    data: {
      employeeCode: 'EMP-002',
      firstName: 'Dinesh',
      lastName: 'V',
      city: 'Chennai',
      departmentId: createdDepts['Service'],
      designationId: createdDesigs['Senior Technician']
    }
  });

  await p.employee.updateMany({
    where: { employeeCode: 'EMP-TEST88' },
    data: {
      employeeCode: 'EMP-003',
      firstName: 'Suresh',
      lastName: 'R',
      city: 'Pondicherry',
      departmentId: createdDepts['Support'],
      designationId: createdDesigs['Field Engineer']
    }
  });

  await p.employee.updateMany({
    where: { employeeCode: 'EMP-004' },
    data: {
      firstName: 'Rekha',
      lastName: '',
      city: 'Vellore HQ',
      departmentId: createdDepts['Service'],
      designationId: createdDesigs['Technician']
    }
  });

  console.log('Database successfully updated with clean Employee IDs, Departments, Designations and Branches!');
  process.exit(0);
}

seed();
