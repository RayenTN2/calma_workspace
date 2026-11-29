import { prisma } from "@/infrastructure/database/prisma";

export async function createParentalAuthorization(data) {
  return prisma.parentalAuthorization.create({ data });
}

export async function findParentalAuthorizationById(id) {
  return prisma.parentalAuthorization.findUnique({
    where: { id },
    select: {
      id: true,
      clientId: true,
      filePath: true,
      fileMimeType: true,
      fileSizeBytes: true,
      status: true,
      submittedAt: true,
    },
  });
}

export async function findLatestParentalAuthorizationForClient(clientId) {
  return prisma.parentalAuthorization.findFirst({
    where: { clientId },
    orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      status: true,
      submittedAt: true,
      decidedAt: true,
      rejectionReason: true,
    },
  });
}

export async function findPendingParentalAuthorizations() {
  return prisma.parentalAuthorization.findMany({
    where: { status: "EN_ATTENTE" },
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      status: true,
      submittedAt: true,
      fileMimeType: true,
      fileSizeBytes: true,
      client: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          profileType: true,
        },
      },
    },
  });
}

export async function findParentalAuthorizations() {
  return prisma.parentalAuthorization.findMany({
    orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      status: true,
      submittedAt: true,
      decidedAt: true,
      rejectionReason: true,
      fileMimeType: true,
      fileSizeBytes: true,
      client: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          profileType: true,
        },
      },
    },
  });
}

export async function decidePendingParentalAuthorization({
  id,
  status,
  validatorId,
  rejectionReason,
}) {
  return prisma.$transaction(async (tx) => {
    const result = await tx.parentalAuthorization.updateMany({
      where: { id, status: "EN_ATTENTE" },
      data: {
        status,
        validatorId,
        decidedAt: new Date(),
        rejectionReason,
      },
    });

    if (result.count === 0) return null;

    return tx.parentalAuthorization.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        decidedAt: true,
        rejectionReason: true,
        validatorId: true,
      },
    });
  });
}
