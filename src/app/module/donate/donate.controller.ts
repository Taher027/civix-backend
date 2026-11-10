import httpStatus from "http-status";
import type { Request, Response } from "express";
import { catchAsync } from "../../../utils/catchAsync";
import { DonationService } from "./donate.service";
import { sendResponse } from "../../../utils/sendResponse";
import config from "../../config";
import { prisma } from "../../lib/prisma";

const createDonation = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;

  const result = await DonationService.createDonation({
    amount: req.body.amount,
    donarId: user?.userID as string,
    payerReference: req.body.payerReference,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Donation initiated successfully",
    data: result,
  });
});

const callback = catchAsync(async (req: Request, res: Response) => {
  const { paymentID, status } = req.query as {
    paymentID: string;
    status: string;
  };

  const donate = await prisma.donate.findUnique({
    where: { bkashPaymentId: paymentID },
    select: { donarId: true },
  });

  const donor = donate?.donarId
    ? await prisma.user.findUnique({
        where: { id: donate.donarId },
        select: { role: true },
      })
    : null;

  const ROLE_PATH: Record<string, string> = {
    CITIZEN: "citizen",
    VOLUNTEER: "volunteer",
    ADMIN: "admin",
  };

  const base = `${config.frontend_url}/${ROLE_PATH[donor?.role ?? ""]}/donate`;

  try {
    const result = await DonationService.handleCallback(paymentID, status);

    return res.redirect(result.success ? `${base}/success` : `${base}/failed`);
  } catch (error) {
    console.error("donation callback error:", error);
    return res.redirect(`${base}/failed`);
  }
});

const getDonationById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await DonationService.getDonationById(id as string);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Donation retrieved successfully",
    data: result,
  });
});

const getMyDonations = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  const result = await DonationService.getMyDonations(user?.userID as string);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "My donations retrieved successfully",
    data: result,
  });
});

export const DonationController = {
  createDonation,
  callback,
  getDonationById,
  getMyDonations,
};
