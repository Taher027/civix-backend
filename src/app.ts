import cookieParser from "cookie-parser";
import express, {
  type Application,
  type Request,
  type Response,
} from "express";
import config from "./app/config";
import cors from "cors";
import notFound from "./app/middleware/notFound";
import { userRoute } from "./app/module/user/user.route";
import { authRouter } from "./app/module/auth/auth.route";
import globalErrorHandler from "./app/middleware/globalErrorHandler";
import { compaintRoute } from "./app/module/compliant/complaint.route";
import { categoryRouter } from "./app/module/category/category.route";
import { complaintCommentRoutes } from "./app/module/complaint_comment/complaint_comment.route";
import { volunteerRouter } from "./app/module/volunteer/volunteer.route";
import { DonationRoutes } from "./app/module/donate/donate.route";
const app: Application = express();
app.use(
  cors({
    origin: config.app_url,
    credentials: true,
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get("/", (req: Request, res: Response) => {
  res.send("Server is running");
});
app.use("/api/user", userRoute);
app.use("/api/auth", authRouter);
app.use("/api/volunteer", volunteerRouter);
app.use("/api/category", categoryRouter);
app.use("/api/donation", DonationRoutes);

app.use("/api/complaints", compaintRoute);
app.use("/api/complaint-comments", complaintCommentRoutes);
app.use(globalErrorHandler);
app.use(notFound);

export default app;
