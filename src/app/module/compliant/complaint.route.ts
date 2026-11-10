import { Router } from "express";
import { complaintControllers } from "./complaint.controller";
import { auth } from "../../middleware/auth";
import { UserRole } from "../../../../prisma/generated/prisma/enums";
import { compaintZodSchemas } from "./complaint.validation";
import { validateRequest } from "../../middleware/validateRequest";
import { parseFormDataJson } from "../../middleware/parseFormDataJson";
import { upload } from "../../lib/multer";
const router = Router();
router.post(
  "/create-complaint",
  upload.array("complaintImage", 5),
  parseFormDataJson,
  validateRequest(compaintZodSchemas.createComplaintSchema),
  auth(UserRole.ADMIN, UserRole.VOLUNTEER, UserRole.CITIZEN),
  complaintControllers.createComplaint,
);
router.get("/", complaintControllers.getAllComplaints);
router.get(
  "/my-applied-complaints",
  auth(UserRole.VOLUNTEER),
  complaintControllers.getMyAppliedComplaint,
);
router.get(
  "/my-complaint",
  auth(UserRole.ADMIN, UserRole.VOLUNTEER, UserRole.CITIZEN),
  complaintControllers.getMyComplaint,
);
router.get("/:id", complaintControllers.getSingleComplaint);

router.patch(
  "/update-complaint/:id",
  validateRequest(compaintZodSchemas.updatedComplaintSchema),
  auth(UserRole.ADMIN, UserRole.VOLUNTEER, UserRole.CITIZEN),
  complaintControllers.updateComplaint,
);
router.patch(
  "/update-complaint-status/:id",
  auth(UserRole.ADMIN),
  complaintControllers.updatedComplaintStatus,
);
router.patch(
  "/update-complaint-vote/:id",
  auth(UserRole.ADMIN, UserRole.VOLUNTEER, UserRole.CITIZEN),
  complaintControllers.updatedComplaintVotes,
);
router.delete(
  "/delete-complaint/:id",
  auth(UserRole.ADMIN),
  complaintControllers.deletedComplaint,
);
export const compaintRoute = router;
