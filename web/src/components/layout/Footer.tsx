export default function Footer() {
  return (
    <footer className="w-full border-t border-t-gray-200 dark:border-t-gray-800 p-8 flex justify-center text-center text-sm text-gray-600 dark:text-gray-400 mt-auto">
      <p>
        &copy; {new Date().getFullYear()} 數學無法黨. All rights reserved.
      </p>
    </footer>
  )
}
