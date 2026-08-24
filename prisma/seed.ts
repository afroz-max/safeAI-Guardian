import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding SafeAI Guardian database...');

  // 1. Create Default User
  const defaultUser = await prisma.user.upsert({
    where: { phone: '+919876543210' },
    update: {
      name: 'Aadya Sharma',
      email: 'aadya@safeai.org',
      language: 'en',
      mode: 'REAL',
    },
    create: {
      id: 'user-primary-1',
      name: 'Aadya Sharma',
      email: 'aadya@safeai.org',
      phone: '+919876543210',
      role: 'USER',
      language: 'en',
      mode: 'REAL',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    },
  });
  console.log(`User created/updated: ${defaultUser.name} (${defaultUser.id})`);

  // 2. Create Trusted Contacts
  const contactsData = [
    {
      id: 'tc-sangamesh-1',
      userId: defaultUser.id,
      name: 'Sangamesh',
      relation: 'Primary Trusted Emergency Contact',
      phone: '+919515947166',
      isPriority: true,
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80',
    },
    {
      id: 'tc-1',
      userId: defaultUser.id,
      name: 'Mom (Radha)',
      relation: 'Parent',
      phone: '+91 98765 00001',
      isPriority: false,
      avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=120&auto=format&fit=crop&q=80',
    },
    {
      id: 'tc-2',
      userId: defaultUser.id,
      name: 'Priya (Best Friend)',
      relation: 'Friend & Flatmate',
      phone: '+91 98765 00002',
      isPriority: false,
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&auto=format&fit=crop&q=80',
    },
  ];

  for (const c of contactsData) {
    await prisma.trustedContact.upsert({
      where: { id: c.id },
      update: c,
      create: c,
    });
  }
  console.log(`Seeded ${contactsData.length} trusted contacts.`);

  // 3. Create Guardians
  const guardiansData = [
    {
      id: 'g-1',
      name: 'Ravi Kumar',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      phone: '+91 98765 43210',
      rating: 4.8,
      totalReviews: 29,
      responseTimeMinutes: 2,
      completedAssists: 27,
      status: 'available',
      badge: 'Certified Responder',
      bio: 'Verified civilian responder & certified CPR first-aider. Active neighborhood watch volunteer.',
      lat: 17.3850,
      lng: 78.4867,
      web3CredentialHash: '0x7b19a3ef982c4418a0029b9f91a0c102a9b3f4e1d2',
    },
    {
      id: 'g-2',
      name: 'Priya Sharma',
      avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
      phone: '+91 98111 22334',
      rating: 4.9,
      totalReviews: 42,
      responseTimeMinutes: 2,
      completedAssists: 38,
      status: 'available',
      badge: 'Hostel Marshall',
      bio: 'Senior hostel warden & self-defense trainer. Quick responder within university campus area.',
      lat: 17.3862,
      lng: 78.4875,
      web3CredentialHash: '0x99a4c82b173eef0021b33fa4429ccae2776d5421',
    },
    {
      id: 'g-3',
      name: 'Ananya Reddy',
      avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80',
      phone: '+91 97000 88990',
      rating: 4.9,
      totalReviews: 18,
      responseTimeMinutes: 3,
      completedAssists: 16,
      status: 'available',
      badge: 'Medical First Responder',
      bio: 'Junior resident doctor & community paramedic volunteer. Emergency first aid equipped.',
      lat: 17.3838,
      lng: 78.4851,
      web3CredentialHash: '0x44fa789cd0032ef1190bc234710bb89c1902ae88',
    },
    {
      id: 'g-4',
      name: 'Officer Vikram Singh',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
      phone: '+91 99887 76655',
      rating: 5.0,
      totalReviews: 64,
      responseTimeMinutes: 3,
      completedAssists: 61,
      status: 'available',
      badge: 'Community Patrol',
      bio: 'Off-duty transit patrol officer & verified community emergency responder.',
      lat: 17.3880,
      lng: 78.4890,
      web3CredentialHash: '0x882190cdbe314f90117acbf810220911776412ab',
    },
    {
      id: 'g-5',
      name: 'Arjun Mehta',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
      phone: '+91 98450 11223',
      rating: 4.7,
      totalReviews: 15,
      responseTimeMinutes: 4,
      completedAssists: 14,
      status: 'available',
      badge: 'Certified Responder',
      bio: 'Commercial safe driver & local shop owner with 24/7 accessible storefront.',
      lat: 17.3820,
      lng: 78.4810,
      web3CredentialHash: '0x33b821af098eef716298acbf09091876541299ab',
    },
  ];

  for (const g of guardiansData) {
    await prisma.guardian.upsert({
      where: { id: g.id },
      update: g,
      create: g,
    });
  }

  // 3b. Create Guardian Reviews in PostgreSQL
  const reviewsData = [
    {
      id: 'r-1',
      guardianId: 'g-1',
      userName: 'Aadya S.',
      rating: 5.0,
      comment: 'Arrived within 2 minutes after SOS was activated near Metro Station. Extremely reassuring.',
      date: 'Yesterday',
      verifiedIncident: true,
    },
    {
      id: 'r-2',
      guardianId: 'g-1',
      userName: 'Kavita M.',
      rating: 4.8,
      comment: 'Escorted safely through dark alley. Verified CPR certified first-aider.',
      date: '3 days ago',
      verifiedIncident: true,
    },
    {
      id: 'r-3',
      guardianId: 'g-2',
      userName: 'Sneha R.',
      rating: 5.0,
      comment: 'Prompt response and coordinated with campus security desk immediately.',
      date: '1 week ago',
      verifiedIncident: true,
    },
    {
      id: 'r-4',
      guardianId: 'g-3',
      userName: 'Meera S.',
      rating: 5.0,
      comment: 'Handled a panic attack situation with immense empathy and medical care.',
      date: 'Last month',
      verifiedIncident: true,
    },
    {
      id: 'r-5',
      guardianId: 'g-4',
      userName: 'Ayesha K.',
      rating: 5.0,
      comment: 'Extremely quick and authoritative. Resolved a harassment situation safely.',
      date: '5 days ago',
      verifiedIncident: true,
    },
  ];

  for (const r of reviewsData) {
    await prisma.guardianReview.upsert({
      where: { id: r.id },
      update: r,
      create: r,
    });
  }
  console.log(`Seeded ${guardiansData.length} verified guardians and ${reviewsData.length} reviews.`);

  // 4. Create Safe Places
  const safePlacesData = [
    {
      id: 'sp-1',
      name: 'Central Police Station (Women Helpdesk)',
      type: 'police',
      address: 'Near Old Gate Road, Sector 4',
      distanceMeters: 650,
      travelMinutes: 8,
      isOpen24x7: true,
      phone: '112 / 040-27850000',
      lat: 17.3875,
      lng: 78.4880,
      verifiedBadge: 'Government Verified 24/7',
      safeRouteNotes: 'Lit main avenue with high CCTV density and constant patrol visibility.',
    },
    {
      id: 'sp-2',
      name: 'City Care Multi-Speciality Hospital',
      type: 'hospital',
      address: 'Metro Pillar 42, Main Road',
      distanceMeters: 450,
      travelMinutes: 5,
      isOpen24x7: true,
      phone: '040-23456789',
      lat: 17.3860,
      lng: 78.4840,
      verifiedBadge: 'Emergency Ward 24/7 Guarded',
      safeRouteNotes: 'Well-lit pedestrian pathway with 24/7 security booth at main entry.',
    },
    {
      id: 'sp-3',
      name: 'Metro Station Safe Hub (Station 14)',
      type: 'metro_hub',
      address: 'Concourse Level, North Gate',
      distanceMeters: 300,
      travelMinutes: 4,
      isOpen24x7: false,
      phone: '040-66778899',
      lat: 17.3845,
      lng: 78.4855,
      verifiedBadge: 'CISF / Security Staffed',
      safeRouteNotes: 'High pedestrian presence, CCTV coverage on all entrance stairways.',
    },
    {
      id: 'sp-4',
      name: 'Apollo 24/7 Pharmacy & Wellness Hub',
      type: 'pharmacy',
      address: 'Shop 12, Commercial Complex',
      distanceMeters: 220,
      travelMinutes: 3,
      isOpen24x7: true,
      phone: '+91 98480 99887',
      lat: 17.3855,
      lng: 78.4870,
      verifiedBadge: 'Safe Haven Commercial Partner',
      safeRouteNotes: 'Brightly illuminated facade with direct street view and active staff.',
    },
    {
      id: 'ts-hyd-pol-1',
      name: 'TS Police DGP Headquarters & SHE Teams Command',
      type: 'police',
      address: 'Lakdikapul, Hyderabad, Telangana 500004',
      distanceMeters: 450,
      travelMinutes: 6,
      isOpen24x7: true,
      phone: '112 / 040-27852435',
      lat: 17.4042,
      lng: 78.4682,
      verifiedBadge: 'Telangana State Central Command',
      safeRouteNotes: 'Well-lit central avenue, 24/7 armed gate and women help desk.',
    },
    {
      id: 'ts-hyd-hosp-1',
      name: 'Osmania General Hospital - 24/7 Trauma Emergency',
      type: 'hospital',
      address: 'Afzal Gunj, Hyderabad, Telangana 500012',
      distanceMeters: 650,
      travelMinutes: 8,
      isOpen24x7: true,
      phone: '040-24600121',
      lat: 17.3753,
      lng: 78.4774,
      verifiedBadge: 'Level-1 State Trauma Center',
      safeRouteNotes: 'Direct ambulance corridor with round-the-clock emergency triage.',
    },
  ];

  for (const sp of safePlacesData) {
    await prisma.safePlace.upsert({
      where: { id: sp.id },
      update: sp,
      create: sp,
    });
  }
  console.log(`Seeded ${safePlacesData.length} verified safe places.`);

  console.log('Database seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
