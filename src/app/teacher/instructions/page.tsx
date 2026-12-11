import { TeacherInstructions } from "@/components/instructions/teacher-instructions"

export default async function TeacherInstructionsPage({ searchParams }: { searchParams: Promise<{ kit?: string }> }) {
  const { kit } = await searchParams
  return <TeacherInstructions initialKit={kit} />
}
