import { defineConfig } from "@playwright/test";
import base from "./playwright.system-tests.config";
export default defineConfig({...base,projects:[
  {name:"main-web",testMatch:"goal-gap-main-web.spec.ts",use:{baseURL:"http://127.0.0.1:3300"}},
  {name:"management-web",testMatch:"mastery-management-web.spec.ts",use:{baseURL:"http://127.0.0.1:5374"}},
]});
