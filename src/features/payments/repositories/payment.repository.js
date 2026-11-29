import { prisma } from "@/infrastructure/database/prisma";

const ROOM_SELECT = {
  id: true,
  name: true,
  capacity: true,
  roomType: true,
  customRoomType: true,
};

const USER_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  profileType: true,
};

const AGENT_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
};

const PAYMENT_INCLUDE = {
  agent: {
    select: AGENT_SELECT,
  },
};

export async function findReservationsForPaymentAgent(
  { status, search } = {},
  client = prisma
) {
  const where = {};

  if (status && status !== "ALL") {
    where.status = status;
  }

  if (search && search.trim()) {
    const term = search.trim();
    where.OR = [
      { room: { name: { contains: term, mode: "insensitive" } } },
      { user: { firstName: { contains: term, mode: "insensitive" } } },
      { user: { lastName: { contains: term, mode: "insensitive" } } },
      { user: { email: { contains: term, mode: "insensitive" } } },
      { payment: { receiptNumber: { contains: term, mode: "insensitive" } } },
    ];
  }

  return client.reservation.findMany({
    where,
    include: {
      room: { select: ROOM_SELECT },
      user: { select: USER_SELECT },
      payment: { include: PAYMENT_INCLUDE },
    },
    orderBy: [{ createdAt: "desc" }],
  });
}

export async function findReservationForPayment(reservationId, client = prisma) {
  return client.reservation.findUnique({
    where: { id: reservationId },
    include: {
      room: { select: ROOM_SELECT },
      user: { select: USER_SELECT },
      payment: { include: PAYMENT_INCLUDE },
    },
  });
}

export async function createPaymentAndConfirmReservation(
  client,
  { reservationId, agentId, amount, currency, method, reference, receiptNumber, notes }
) {
  const payment = await client.payment.create({
    data: {
      reservationId,
      agentId,
      amount,
      currency,
      method,
      reference,
      receiptNumber,
      notes,
    },
    include: {
      agent: { select: AGENT_SELECT },
      reservation: {
        include: {
          room: { select: ROOM_SELECT },
          user: { select: USER_SELECT },
        },
      },
    },
  });

  const reservation = await client.reservation.update({
    where: { id: reservationId },
    data: { status: "CONFIRMED" },
    include: {
      room: { select: ROOM_SELECT },
      user: { select: USER_SELECT },
      payment: { include: PAYMENT_INCLUDE },
    },
  });

  return { payment, reservation };
}

export async function findPaymentByIdOrReservationId(id, client = prisma) {
  return client.payment.findFirst({
    where: {
      OR: [{ id }, { reservationId: id }],
    },
    include: {
      agent: { select: AGENT_SELECT },
      reservation: {
        include: {
          room: { select: ROOM_SELECT },
          user: { select: USER_SELECT },
        },
      },
    },
  });
}
