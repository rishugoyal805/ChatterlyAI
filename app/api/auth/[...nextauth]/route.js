import NextAuth from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { connectToDatabase } from "@/lib/mongodb";
import { findUserByEmail, normalizeEmail } from "@/lib/validation";
import bcrypt from "bcryptjs";

export const authOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),

    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },

      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Missing credentials");
        }

        const { db } = await connectToDatabase();

        const user = await findUserByEmail(db, credentials.email);

        if (!user) throw new Error("User not found");
        if (!user.password) {
          throw new Error("Please sign in with Google or set a password in Profile");
        }

        const isMatch = await bcrypt.compare(
          credentials.password,
          user.password
        );

        if (!isMatch) throw new Error("Incorrect password");

        return {
          id: user._id.toString(),
          email: user.email,
          name: user.name || "",
          tokenVersion: user.tokenVersion ?? 0,
        };
      },
    }),
  ],

  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60,
  },

  callbacks: {
    async signIn({ user }) {
      try {
        const { db } = await connectToDatabase();

        const existingUser = await findUserByEmail(db, user.email);

        if (!existingUser) {
          const newUser = await db.collection("users").insertOne({
            email: normalizeEmail(user.email),
            name: user.name || "",
            createdAt: new Date(),
            lastLoginAt: new Date(),
            emailVerified: true,
            tokenVersion: 0,
            password: "",
            nickname: "",
            chats_arr: [],
            frnd_arr: [],
          });

          user.id = newUser.insertedId.toString();
          user.tokenVersion = 0;
        } else {
          user.id = existingUser._id.toString();
          user.tokenVersion = existingUser.tokenVersion ?? 0;
          await db.collection("users").updateOne(
            { _id: existingUser._id },
            { $set: { lastLoginAt: new Date(), emailVerified: true } }
          );
        }

        return true;
      } catch (err) {
        console.error(err);
        return false;
      }
    },

    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.tokenVersion = user.tokenVersion ?? 0;
      }
      return token;
    },

    async session({ session, token }) {
      session.user.id = token.id;
      session.user.tokenVersion = token.tokenVersion ?? 0;
      return session;
    },

    async redirect({ url, baseUrl }) {
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      try {
        if (new URL(url).origin === baseUrl) return url;
      } catch {
        // ignore invalid redirect URLs
      }
      return `${baseUrl}/dashboard`;
    },
  },

  pages: {
    signIn: "/login",
  },

  secret: process.env.NEXTAUTH_SECRET,
};

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
