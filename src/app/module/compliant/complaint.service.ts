import { AppError } from "../../../utils/AppError";
import { prisma } from "../../lib/prisma";
import type { RequestUser } from "../../middleware/auth";
import httpStatus from "http-status";
import {
  ALLOWED_STATUSES,
  type ICreateComplaintInput,
  type IStatusUpdate,
  type IUpdateComplaintInput,
  type TStatus,
} from "./complaint.interface";
import {
  ComplaintStatus,
  type Prisma,
} from "../../../../prisma/generated/prisma/client";
import type { TComplaintFilters } from "../../../shared/pick";
import type { UploadApiResponse } from "cloudinary";
import { cloudinary } from "../../lib/cloudinary";

const createComplaintToDB = async (
  payload: ICreateComplaintInput,
  complaintImages: Express.Multer.File[],
  user: RequestUser,
) => {
  const existingCategory = await prisma.category.findFirst({
    where: {
      id: payload.categoryId,
    },
  });
  if (!existingCategory) {
    throw new AppError(httpStatus.NOT_FOUND, "Category does not exists!");
  }
  const existingComplaint = await prisma.complaint.findFirst({
    where: {
      createdBy: user.userID,
      title: payload.title,
    },
  });
  if (existingComplaint) {
    throw new AppError(
      httpStatus.CONFLICT,
      "This compalint alreday added by you!",
    );
  }

  // upload image to cloudinary
  const uploadResults = await Promise.all(
    (complaintImages ?? []).map((file) => {
      return new Promise<UploadApiResponse>((resolve, reject) => {
        cloudinary.uploader
          .upload_stream(
            {
              resource_type: "auto",
              folder: "complaint-solutions",
            },
            (error, result) => {
              if (error) {
                return reject(error);
              }

              if (!result) {
                return reject(
                  new AppError(
                    httpStatus.INTERNAL_SERVER_ERROR,
                    "No result returned from Cloudinary",
                  ),
                );
              }

              resolve(result);
            },
          )
          .end(file.buffer);
      });
    }),
  );

  const complaintImage = uploadResults.map((r) => r.secure_url);

  const compalint = prisma.complaint.create({
    data: {
      ...payload,
      initialImages: complaintImage,
      createdBy: user.userID,
    },
  });

  return compalint;
};
const getAllComplaintsFromDb = async (filters: TComplaintFilters) => {
  const {
    title,
    city,
    location,
    status,
    priority,
    categoryId,
    searchTerm,
    page,
    limit,
  } = filters;

  const andConditions: Prisma.ComplaintWhereInput[] = [];

  andConditions.push({
    status: {
      notIn: ["DELETED", "REJECTED"],
    },
  });

  if (searchTerm) {
    andConditions.push({
      OR: [
        { title: { contains: searchTerm, mode: "insensitive" } },
        { city: { contains: searchTerm, mode: "insensitive" } },
        { location: { contains: searchTerm, mode: "insensitive" } },
      ],
    });
  }
  if (title) {
    andConditions.push({ title: { contains: title, mode: "insensitive" } });
  }
  if (city) {
    andConditions.push({ city: { contains: city, mode: "insensitive" } });
  }
  if (location) {
    andConditions.push({
      location: { contains: location, mode: "insensitive" },
    });
  }
  if (status) {
    andConditions.push({ status: status });
  }
  if (priority) {
    andConditions.push({ priority: priority });
  }
  if (categoryId) {
    andConditions.push({
      category: {
        id: categoryId,
      },
    });
  }

  const whereConditions: Prisma.ComplaintWhereInput =
    andConditions.length > 0 ? { AND: andConditions } : {};

  if (!page && !limit) {
    return prisma.complaint.findMany({
      where: whereConditions,
      include: { category: true },
    });
  }

  const currentPage = Math.max(Number(page) || 1, 1);
  const take = Math.min(Math.max(Number(limit) || 8, 1), 50);
  const skip = (currentPage - 1) * take;

  const [data, total] = await Promise.all([
    prisma.complaint.findMany({
      where: whereConditions,
      include: { category: true },
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.complaint.count({ where: whereConditions }),
  ]);

  return {
    data,
    meta: {
      page: currentPage,
      limit: take,
      total,
      totalPages: Math.ceil(total / take),
    },
  };
};
const getMyComplaintFromDb = async (userId: string) => {
  const existingUser = await prisma.user.findUnique({
    where: {
      id: userId,
    },
  });
  if (!existingUser) {
    throw new AppError(httpStatus.NOT_FOUND, "User not Valid!");
  }
  const result = await prisma.complaint.findMany({
    where: {
      createdBy: existingUser.id,
    },
    include: {
      category: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return result;
};
const getSingleComplaintFromDb = async (id: string) => {
  const complaint = await prisma.complaint.findUniqueOrThrow({
    where: { id },
    include: {
      category: true,
      complaintVolunteers: true,
    },
  });
  return complaint;
};
const getMyAppiedCompalintsFromDb = async (id: string, status?: string) => {
  // ?status=ACCEPTED ba ?status=ACCEPTED,RESOLVED
  const statuses = status
    ?.split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s): s is TStatus => ALLOWED_STATUSES.includes(s as TStatus));

  const complaints = await prisma.complaintVolunteer.findMany({
    where: {
      volunteer: { userId: id },
      ...(statuses?.length ? { status: { in: statuses } } : {}),
    },
    orderBy: { appliedAt: "desc" },
  });

  return complaints;
};
const increamentComplaintVotes = async (id: string) => {
  const existingComplaint = await prisma.complaint.findFirst({
    where: { id },
    select: { id: true, upvotes: true },
  });
  if (!existingComplaint) {
    throw new AppError(httpStatus.NOT_FOUND, "Complaint not found !");
  }

  const updatedComplaint = await prisma.complaint.update({
    where: { id },
    data: {
      upvotes: {
        increment: 1,
      },
    },
  });
  return updatedComplaint;
};
const updateComplaintToDB = async (
  payload: IUpdateComplaintInput,
  id: string,
  user: RequestUser,
) => {
  const existingComplaint = await prisma.complaint.findUnique({
    where: {
      id: id,
    },
    select: {
      createdBy: true,
      status: true,
    },
  });
  if (!existingComplaint) {
    throw new AppError(httpStatus.NOT_FOUND, "Complaint does not exists!");
  }
  if (user.userID !== existingComplaint.createdBy) {
    throw new AppError(httpStatus.UNAUTHORIZED, "Unauthorized Access!");
  }
  if (existingComplaint.status === ComplaintStatus.DELETED) {
    throw new AppError(httpStatus.BAD_REQUEST, "Complaint not Found!");
  }
  const {
    title,
    description,
    short_description,
    city,
    location,
    mapURL,
    initialImages,
  } = payload;

  const updatedComplaint = await prisma.complaint.update({
    where: { id },
    data: {
      title,
      description,
      short_description,
      mapURL,
      initialImages,
      location,
      city,
    },
  });

  return updatedComplaint;
};
const updateCompliantStatus = async (id: string, payload: IStatusUpdate) => {
  const existingComplaint = await prisma.complaint.findFirst({
    where: { id: id },
    select: {
      id: true,
      title: true,
      status: true,
    },
  });
  if (!existingComplaint) {
    throw new AppError(httpStatus.NOT_FOUND, "compalint not found!");
  }

  if (existingComplaint.status === ComplaintStatus.REJECTED) {
    throw new AppError(httpStatus.NOT_FOUND, "Compalint already rejected");
  }
  if (existingComplaint.status === ComplaintStatus.DELETED) {
    throw new AppError(httpStatus.NOT_FOUND, "Compalint not found");
  }
  if (existingComplaint.status === ComplaintStatus.RESOLVED) {
    throw new AppError(httpStatus.NOT_FOUND, "Compalint already resolved");
  }
  const upadtedStatus = await prisma.complaint.update({
    where: { id },
    data: {
      status: payload.status,
    },
  });
  return upadtedStatus;
};
const deleteComplaint = async (id: string) => {
  const existingComplaint = await prisma.complaint.findFirst({
    where: { id: id },
    select: {
      id: true,
    },
  });
  if (!existingComplaint) {
    throw new AppError(httpStatus.NOT_FOUND, "Complaint not found!");
  }

  const deletedComplaint = await prisma.complaint.update({
    where: { id },
    data: {
      status: ComplaintStatus.DELETED,
    },
  });
  return deletedComplaint;
};

export const complaintServices = {
  createComplaintToDB,
  getAllComplaintsFromDb,
  getMyAppiedCompalintsFromDb,
  getMyComplaintFromDb,
  getSingleComplaintFromDb,
  increamentComplaintVotes,
  updateComplaintToDB,
  updateCompliantStatus,
  deleteComplaint,
};
